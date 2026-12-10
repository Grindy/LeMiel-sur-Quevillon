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
import { ventesBrutesAnnee } from "@/lib/services/ventes";
import { stripe } from "@/lib/stripe";
import { anneeCivile, doitPercevoirTaxes } from "@/lib/taxes";

type UtilisateurAbonne = Pick<Utilisateur, "id" | "prenom" | "nom" | "courriel" | "stripeCustomerId">;

export type ResultatSessionAbonnement = { ok: true; url: string } | { ok: false; message: string };

// Client Stripe de l'utilisateur : celui de Utilisateur.stripeCustomerId, sinon créé et enregistré.
// La clé d'idempotence évite deux clients Stripe pour un double clic (24 h chez Stripe). La mise à
// jour est conditionnelle : si une autre requête a enregistré un client entre-temps, on garde le sien.
// Le même client sert ensuite aux commandes (#60 le passe à Checkout quand il existe).
export async function obtenirClientStripe(utilisateur: UtilisateurAbonne): Promise<string> {
  if (utilisateur.stripeCustomerId) return utilisateur.stripeCustomerId;

  const client = await stripe().customers.create(
    {
      email: utilisateur.courriel,
      name: `${utilisateur.prenom} ${utilisateur.nom}`.trim(),
      metadata: { utilisateurId: utilisateur.id },
      preferred_locales: ["fr-CA"],
    },
    { idempotencyKey: `client-${utilisateur.id}` },
  );

  const { count } = await prisma.utilisateur.updateMany({
    where: { id: utilisateur.id, stripeCustomerId: null },
    data: { stripeCustomerId: client.id },
  });
  if (count > 0) return client.id;

  const enregistre = await prisma.utilisateur.findUniqueOrThrow({
    where: { id: utilisateur.id },
    select: { stripeCustomerId: true },
  });
  return enregistre.stripeCustomerId ?? client.id;
}

// Crée la session d'abonnement et renvoie l'adresse de la page de paiement de Stripe, ou un refus si
// le client est déjà abonné (UC-07, 1a). Lance une erreur si Stripe ou la configuration fait défaut.
export async function creerSessionAbonnement(params: {
  utilisateur: UtilisateurAbonne;
  origine: string;
  maintenant?: Date;
}): Promise<ResultatSessionAbonnement> {
  const { utilisateur, origine, maintenant = new Date() } = params;

  const prixId = process.env.STRIPE_PRICE_AMIS;
  if (!prixId) throw new Error("STRIPE_PRICE_AMIS est absente : lancez « npm run stripe:prix-amis ».");

  // 1. Déjà abonné selon la BD : refus sans appeler Stripe
  const abonnement = await prisma.abonnement.findUnique({
    where: { utilisateurId: utilisateur.id },
    select: { statut: true },
  });
  const refusBd = refusAbonnement({ abonnement, statutsStripe: [] });
  if (refusBd) return { ok: false, message: refusBd };

  // 2. Déjà abonné selon Stripe : le webhook de #79 n'est peut-être pas encore arrivé
  const clientStripeId = await obtenirClientStripe(utilisateur);
  const abonnementsStripe = await stripe().subscriptions.list({ customer: clientStripeId, status: "all", limit: 20 });
  const refusStripe = refusAbonnement({ abonnement, statutsStripe: abonnementsStripe.data.map((a) => a.status) });
  if (refusStripe) return { ok: false, message: refusStripe };

  // 3. Une seule page de paiement d'abonnement ouverte à la fois : sinon deux onglets payés
  //    créeraient deux abonnements. Les sessions précédentes sont expirées avant d'en créer une.
  await expirerSessionsAbonnementOuvertes(clientStripeId);

  // 4. Taxes selon le seuil de 30 000 $ (RM-17), avec le prix mensuel comme montant de la vente
  const percevoirTaxes = doitPercevoirTaxes({
    ventesAnneeEnCents: await ventesBrutesAnnee(anneeCivile(maintenant)),
    commandeEnCents: PRIX_AMIS_EN_CENTS,
  });

  const session = await stripe().checkout.sessions.create(
    parametresSessionAbonnement({
      clientStripeId,
      prixId,
      utilisateurId: utilisateur.id,
      tauxTaxes: tauxTaxesAbonnement(percevoirTaxes),
      origine,
    }),
  );
  if (!session.url) throw new Error(`Session Stripe ${session.id} sans adresse de paiement.`);
  return { ok: true, url: session.url };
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
