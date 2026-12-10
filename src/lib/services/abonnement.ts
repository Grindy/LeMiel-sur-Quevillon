import "server-only";

// Session Stripe Checkout de l'abonnement « Amis du Rûcher » (US-11, #78). La logique de décision
// (refus, taxes, paramètres) est dans src/lib/abonnement-checkout.ts (pur, testé).
// L'abonnement n'est PAS enregistré ici : c'est le webhook (checkout.session.completed en mode
// abonnement et invoice.paid, #79) qui le crée en BD (RM-15).

import type { Utilisateur } from "@prisma/client";
import {
  parametresSessionAbonnement,
  PRIX_AMIS_EN_CENTS,
  refusAbonnement,
  tauxTaxesAbonnement,
} from "@/lib/abonnement-checkout";
import { prisma } from "@/lib/prisma";
import { adresseRetourPortail, MESSAGE_AUCUN_ABONNEMENT } from "@/lib/portail";
import { clientStripeExistant, obtenirClientStripe } from "@/lib/services/client-stripe";
import { ventesBrutesAnnee } from "@/lib/services/ventes";
import { stripe } from "@/lib/stripe";
import { anneeCivile, doitPercevoirTaxes } from "@/lib/taxes";

export type ResultatSessionAbonnement = { ok: true; url: string } | { ok: false; message: string };

export const MESSAGE_MODE_DEMO = "Ce compte n'existe pas dans la base de données (mode démo) : connectez-vous avec un vrai compte.";

// Crée la session d'abonnement et renvoie l'adresse de la page de paiement de Stripe, ou un refus si
// le client est déjà abonné (UC-07, 1a). Lance une erreur si Stripe ou la configuration fait défaut.
//
// Une seule demande à la fois par utilisateur (revue #153) : la ligne Utilisateur est verrouillée
// (SELECT … FOR UPDATE) pendant les étapes 2 à 5. Sans verrou, deux onglets qui cliquent en même
// temps ne trouveraient chacun aucune session ouverte et en créeraient deux, payables toutes les
// deux. La transaction reste ouverte pendant les appels à Stripe (quelques secondes) : elle ne
// verrouille que la fiche de cet utilisateur, pas les produits.
export async function creerSessionAbonnement(params: {
  utilisateur: Pick<Utilisateur, "id">;
  origine: string;
  maintenant?: Date;
}): Promise<ResultatSessionAbonnement> {
  const { utilisateur, origine, maintenant = new Date() } = params;

  const prixId = process.env.STRIPE_PRICE_AMIS;
  if (!prixId) throw new Error("STRIPE_PRICE_AMIS est absente : lancez « npm run stripe:prix-amis ».");

  return prisma.$transaction(
    async (tx) => {
      await tx.$queryRaw`SELECT id FROM "Utilisateur" WHERE id = ${utilisateur.id} FOR UPDATE`;
      // Fiche relue sous le verrou (client Stripe à jour). Absente : utilisateur du mode démo; on
      // refuse avant de créer un client Stripe qui ne serait relié à rien.
      const fiche = await tx.utilisateur.findUnique({
        where: { id: utilisateur.id },
        select: { id: true, prenom: true, nom: true, courriel: true, stripeCustomerId: true },
      });
      if (!fiche) return { ok: false as const, message: MESSAGE_MODE_DEMO };

      // 1. Déjà abonné selon la BD : refus sans appeler Stripe
      const abonnement = await tx.abonnement.findUnique({
        where: { utilisateurId: fiche.id },
        select: { statut: true },
      });
      const refusBd = refusAbonnement({ abonnement, statutsStripe: [] });
      if (refusBd) return { ok: false as const, message: refusBd };

      // 2. Déjà abonné selon Stripe : le webhook de #79 n'est peut-être pas encore arrivé
      const clientStripeId = await obtenirClientStripe(fiche, tx);
      const abonnementsStripe = await stripe().subscriptions.list({ customer: clientStripeId, status: "all", limit: 20 });
      const refusStripe = refusAbonnement({ abonnement, statutsStripe: abonnementsStripe.data.map((a) => a.status) });
      if (refusStripe) return { ok: false as const, message: refusStripe };

      // 3. Une seule tentative ouverte à la fois : les abonnements « incomplete » (3-D Secure en
      //    attente, encore payables pendant 23 h) sont annulés, et les pages de paiement d'abonnement
      //    encore ouvertes sont expirées. Sinon, le client pourrait finir par payer les deux.
      await annulerAbonnementsIncomplets(abonnementsStripe.data);
      await expirerSessionsAbonnementOuvertes(clientStripeId);

      // 4. Taxes selon le seuil de 30 000 $ (RM-17), avec le prix mensuel comme montant de la vente
      const percevoirTaxes = doitPercevoirTaxes({
        ventesAnneeEnCents: await ventesBrutesAnnee(anneeCivile(maintenant)),
        commandeEnCents: PRIX_AMIS_EN_CENTS,
      });

      // 5. Session de paiement
      const session = await stripe().checkout.sessions.create(
        parametresSessionAbonnement({
          clientStripeId,
          prixId,
          utilisateurId: fiche.id,
          tauxTaxes: tauxTaxesAbonnement(percevoirTaxes),
          origine,
        }),
      );
      if (!session.url) throw new Error(`Session Stripe ${session.id} sans adresse de paiement.`);
      return { ok: true as const, url: session.url };
    },
    { maxWait: 10_000, timeout: 30_000 },
  );
}

// « Gérer mon abonnement » (US-12, #81) : session du portail client de Stripe, configurée par
// « npm run stripe:portail » (#80) : changer sa carte, annuler à la fin de la période payée sans
// remboursement (RM-09), voir ses factures. Les changements faits dans le portail reviennent par les
// webhooks customer.subscription.updated et .deleted (#82).
// Ouvert à tout client qui a un client Stripe (pas seulement aux Amis valides) : un abonné en
// retard doit pouvoir changer sa carte (US-13). Lance une erreur si Stripe ou la configuration fait
// défaut.
export async function creerSessionPortail(params: {
  utilisateur: Pick<Utilisateur, "id">;
  origine: string;
  pageRetour: unknown;
}): Promise<ResultatSessionAbonnement> {
  const { utilisateur, origine, pageRetour } = params;

  const configuration = process.env.STRIPE_PORTAIL_CONFIG;
  if (!configuration) throw new Error("STRIPE_PORTAIL_CONFIG est absente : lancez « npm run stripe:portail ».");

  const fiche = await prisma.utilisateur.findUnique({
    where: { id: utilisateur.id },
    select: { id: true, stripeCustomerId: true },
  });
  if (!fiche) return { ok: false, message: MESSAGE_MODE_DEMO };

  // Client absent, ou d'un autre compte Stripe ou d'un autre mode (oublié par clientStripeExistant)
  const clientStripeId = await clientStripeExistant(fiche);
  if (!clientStripeId) return { ok: false, message: MESSAGE_AUCUN_ABONNEMENT };

  const session = await stripe().billingPortal.sessions.create({
    customer: clientStripeId,
    configuration,
    locale: "fr-CA",
    return_url: adresseRetourPortail(origine, pageRetour),
  });
  return { ok: true, url: session.url };
}

// Retour de Stripe sur ?abonnement=succes&session_id=… (revue #153) : vrai seulement si la session
// est un abonnement de CET utilisateur, payé. Un invité ou une adresse tapée à la main ne voit pas
// la popup de remerciement. Si Stripe ne répond pas, on ne l'affiche pas non plus.
export async function sessionAbonnementPayee(utilisateurId: string, sessionId: string): Promise<boolean> {
  try {
    const session = await stripe().checkout.sessions.retrieve(sessionId);
    return session.mode === "subscription" && session.client_reference_id === utilisateurId && session.status === "complete";
  } catch (erreur) {
    console.error(`Lecture de la session d'abonnement ${sessionId} impossible :`, erreur);
    return false;
  }
}

// Annule les abonnements « incomplete » (première facture en attente de 3-D Secure) avant une
// nouvelle tentative. Une erreur (payé ou expiré entre-temps) est seulement journalisée.
async function annulerAbonnementsIncomplets(abonnements: { id: string; status: string }[]): Promise<void> {
  await Promise.all(
    abonnements
      .filter((a) => a.status === "incomplete")
      .map(async (a) => {
        try {
          await stripe().subscriptions.cancel(a.id);
        } catch (erreur) {
          console.error(`Abonnement Stripe incomplet ${a.id} non annulé :`, erreur);
        }
      }),
  );
}

// Expire les sessions Checkout d'abonnement encore ouvertes du client. Une erreur (session payée ou
// expirée entre-temps) est seulement journalisée : la vérification de l'étape 2 reste le filet.
async function expirerSessionsAbonnementOuvertes(clientStripeId: string): Promise<void> {
  const ouvertes = await stripe().checkout.sessions.list({ customer: clientStripeId, status: "open", limit: 20 });
  await Promise.all(
    ouvertes.data
      .filter((session) => session.mode === "subscription")
      .map(async (session) => {
        try {
          await stripe().checkout.sessions.expire(session.id);
        } catch (erreur) {
          console.error(`Session d'abonnement Stripe ${session.id} non expirée :`, erreur);
        }
      }),
  );
}
