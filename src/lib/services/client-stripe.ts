import "server-only";

// Client Stripe de l'utilisateur (Utilisateur.stripeCustomerId), partagé par l'abonnement (#78) et
// les commandes (#60). Revue de #153 :
// - Le client enregistré peut venir d'un autre compte Stripe (chaque membre de l'équipe a sa clé de
//   test, la BD est partagée) ou d'un autre mode (Preview en test et Production en réel sur la même
//   BD). Stripe répond alors « No such customer » : on l'oublie au lieu de bloquer l'abonnement et
//   les commandes.
// - Le courriel et le nom sont recopiés chez Stripe quand ils changent dans « Mon compte » (US-26).
// - À la suppression du compte (US-28), le client est supprimé chez Stripe (ENF-05, Loi 25).

import { createHash } from "node:crypto";
import type { Prisma, PrismaClient, Utilisateur } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { stripe } from "@/lib/stripe";

type Bd = PrismaClient | Prisma.TransactionClient;
type FicheClient = Pick<Utilisateur, "id" | "prenom" | "nom" | "courriel" | "stripeCustomerId">;

function estClientIntrouvable(erreur: unknown): boolean {
  return (erreur as { code?: string }).code === "resource_missing";
}

// Client enregistré s'il existe (et n'est pas supprimé) dans le compte Stripe de la clé, sinon null.
// Un client introuvable est retiré de la fiche (conditionnel : si une autre requête en a enregistré
// un nouveau entre-temps, on garde le sien).
export async function clientStripeExistant(
  utilisateur: Pick<Utilisateur, "id" | "stripeCustomerId">,
  bd: Bd = prisma,
): Promise<string | null> {
  const { id, stripeCustomerId } = utilisateur;
  if (!stripeCustomerId) return null;
  try {
    const client = await stripe().customers.retrieve(stripeCustomerId);
    if (!client.deleted) return client.id;
  } catch (erreur) {
    if (!estClientIntrouvable(erreur)) throw erreur;
  }
  console.warn(`Client Stripe ${stripeCustomerId} introuvable pour ${id} (autre compte ou autre mode) : oublié.`);
  await bd.utilisateur.updateMany({ where: { id, stripeCustomerId }, data: { stripeCustomerId: null } });
  return null;
}

// Client Stripe de l'utilisateur : celui de la fiche s'il existe chez Stripe, sinon créé et
// enregistré. La clé d'idempotence évite deux clients pour un double clic (24 h chez Stripe); elle
// contient une empreinte des paramètres, car Stripe refuse une clé réutilisée avec d'autres
// paramètres (nom modifié entre deux essais) ou renverrait un client oublié (ancien client).
export async function obtenirClientStripe(fiche: FicheClient, bd: Bd = prisma): Promise<string> {
  const existant = await clientStripeExistant(fiche, bd);
  if (existant) return existant;

  const parametres = {
    email: fiche.courriel,
    name: `${fiche.prenom} ${fiche.nom}`.trim(),
    metadata: { utilisateurId: fiche.id },
    preferred_locales: ["fr-CA"],
  };
  const empreinte = createHash("sha256")
    .update(JSON.stringify([parametres.email, parametres.name, fiche.stripeCustomerId ?? ""]))
    .digest("hex")
    .slice(0, 16);
  const client = await stripe().customers.create(parametres, { idempotencyKey: `client-${fiche.id}-${empreinte}` });

  const { count } = await bd.utilisateur.updateMany({
    where: { id: fiche.id, stripeCustomerId: null },
    data: { stripeCustomerId: client.id },
  });
  if (count > 0) return client.id;

  const enregistre = await bd.utilisateur.findUniqueOrThrow({
    where: { id: fiche.id },
    select: { stripeCustomerId: true },
  });
  return enregistre.stripeCustomerId ?? client.id;
}

// Recopie chez Stripe le courriel ou le nom modifiés dans « Mon compte » : la page de paiement et
// les reçus de Stripe utilisent ceux du client. Un échec est seulement journalisé (la modification
// est déjà enregistrée chez nous).
export async function mettreAJourClientStripe(
  stripeCustomerId: string | null,
  donnees: { courriel?: string; prenom?: string; nom?: string },
): Promise<void> {
  if (!stripeCustomerId) return;
  const { courriel, prenom, nom } = donnees;
  try {
    await stripe().customers.update(stripeCustomerId, {
      ...(courriel && { email: courriel }),
      ...(prenom !== undefined && nom !== undefined && { name: `${prenom} ${nom}`.trim() }),
    });
  } catch (erreur) {
    if (!estClientIntrouvable(erreur)) {
      console.error(`Mise à jour du client Stripe ${stripeCustomerId} impossible :`, erreur);
    }
  }
}

// Supprime le client chez Stripe après l'anonymisation (US-28). Stripe annule alors ses abonnements
// encore ouverts; les paiements passés restent (comptabilité) et peuvent encore être remboursés.
export async function supprimerClientStripe(stripeCustomerId: string | null): Promise<void> {
  if (!stripeCustomerId) return;
  try {
    await stripe().customers.del(stripeCustomerId);
  } catch (erreur) {
    if (!estClientIntrouvable(erreur)) {
      console.error(`Suppression du client Stripe ${stripeCustomerId} impossible :`, erreur);
    }
  }
}

// Statuts Stripe d'un abonnement encore ouvert : il serait facturé (ou pourrait encore être payé,
// pour « incomplete »). « canceled » et « incomplete_expired » sont déjà fermés.
const STATUTS_FERMES = new Set(["canceled", "incomplete_expired"]);

// Expire les sessions Checkout d'abonnement encore ouvertes du client (« Je m'abonne! », #78, et
// suppression du compte, #96). Une erreur (session payée ou expirée entre-temps) est seulement
// journalisée : l'appelant vérifie ensuite les abonnements chez Stripe.
export async function expirerSessionsAbonnementOuvertes(clientStripeId: string): Promise<void> {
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

// Annule immédiatement, sans remboursement, les abonnements encore ouverts du client chez Stripe
// (US-28, critère 3, #96) : la personne qui supprime son compte n'est plus facturée. Pas de prorata
// ni de facture finale : la période en cours reste payée, sans remboursement. Renvoie le nombre
// d'abonnements annulés. Lance une erreur si Stripe ne répond pas : l'appelant ne supprime alors
// rien (sinon le compte serait supprimé et l'abonnement encore facturé).
// Les pages de paiement « Je m'abonne! » encore ouvertes (autre onglet) sont expirées d'ABORD (revue
// #160) : sinon elles resteraient payables pour un compte anonymisé. Une page payée juste avant son
// expiration a créé un abonnement, que la liste lue ensuite contient et qui est donc annulé.
export async function annulerAbonnementsStripe(
  utilisateur: Pick<Utilisateur, "id" | "stripeCustomerId">,
): Promise<number> {
  const clientStripeId = await clientStripeExistant(utilisateur);
  if (!clientStripeId) return 0;
  await expirerSessionsAbonnementOuvertes(clientStripeId);
  const abonnements = await stripe().subscriptions.list({ customer: clientStripeId, status: "all", limit: 20 });
  const ouverts = abonnements.data.filter((a) => !STATUTS_FERMES.has(a.status));
  for (const abonnement of ouverts) {
    await stripe().subscriptions.cancel(abonnement.id, { prorate: false, invoice_now: false });
  }
  return ouverts.length;
}
