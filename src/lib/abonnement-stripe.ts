// Abonnement « Amis du Rûcher » enregistré à partir de Stripe (US-11, #79) : fonctions PURES (pas
// de « server-only », pas d'accès à la BD ni à Stripe), testées par Vitest. Les écritures sont dans
// src/lib/webhooks-stripe.ts.
//
// Les webhooks checkout.session.completed (mode abonnement) et invoice.paid relisent l'abonnement
// chez Stripe et enregistrent son état ACTUEL. Stripe n'envoie pas les événements dans l'ordre
// (invoice.paid arrive souvent avant checkout.session.completed) : relire l'état donne le même
// résultat quel que soit l'ordre, et un événement rejoué ne fait que réécrire les mêmes valeurs.

import type { Abonnement, StatutAbonnement } from "@prisma/client";

// Champs utiles d'un abonnement Stripe (Stripe.Subscription) : on ne dépend pas du type complet
export type AbonnementLu = {
  id: string;
  status: string;
  cancel_at_period_end: boolean;
  cancel_at: number | null;
  metadata: Record<string, string> | null;
  items: { data: { current_period_end: number; price: { id: string } }[] };
};

// Champs utiles d'une facture Stripe (Stripe.Invoice)
export type FactureLue = {
  billing_reason: string | null;
  parent: { subscription_details: { subscription: string | { id: string } } | null } | null;
};

export type DonneesAbonnement = Pick<
  Abonnement,
  "stripeSubscriptionId" | "stripePriceId" | "statut" | "finPeriodeCourante" | "annuleFinPeriode"
> & { graceJusquA?: null };

// Statuts de Stripe → StatutAbonnement. « paused » n'arrive qu'après un essai sans carte (aucun essai
// ici) : traité comme impayé (pas d'accès, abonnement encore ouvert chez Stripe). Statut inconnu
// (ajouté par une version future de l'API) : null, l'abonnement n'est pas enregistré.
const STATUTS: Record<string, StatutAbonnement> = {
  active: "ACTIF",
  trialing: "ACTIF",
  past_due: "EN_RETARD",
  unpaid: "IMPAYE",
  paused: "IMPAYE",
  canceled: "ANNULE",
  incomplete: "INCOMPLET",
  incomplete_expired: "INCOMPLET",
};

export function statutDepuisStripe(statut: string): StatutAbonnement | null {
  return STATUTS[statut] ?? null;
}

// Statuts d'un abonnement terminé ou jamais payé : il ne remplace jamais un AUTRE abonnement déjà
// enregistré pour l'utilisateur (voir decisionEnregistrement).
const STATUTS_FERMES: ReadonlySet<StatutAbonnement> = new Set(["ANNULE", "INCOMPLET"]);

// Valeurs à écrire dans la ligne Abonnement, ou null si le statut est inconnu.
// - finPeriodeCourante : depuis la version d'API 2025-03-31, la période est sur chaque élément de
//   l'abonnement (items.data[].current_period_end); un seul élément ici (le prix des Amis).
// - annuleFinPeriode (RM-09) : annulation demandée dans le portail (cancel_at_period_end) ou à une
//   date précise (cancel_at); l'accès reste valide jusque-là.
// - graceJusquA est remis à null quand l'abonnement redevient ACTIF (US-13, critère 2); sinon il
//   n'est pas touché (il est fixé par invoice.payment_failed, #83).
export function donneesAbonnement(abonnement: AbonnementLu): DonneesAbonnement | null {
  const statut = statutDepuisStripe(abonnement.status);
  const element = abonnement.items.data[0];
  if (!statut || !element) return null;

  const finPeriode = Math.max(...abonnement.items.data.map((e) => e.current_period_end));
  return {
    stripeSubscriptionId: abonnement.id,
    stripePriceId: element.price.id,
    statut,
    finPeriodeCourante: new Date(finPeriode * 1000),
    annuleFinPeriode: abonnement.cancel_at_period_end || abonnement.cancel_at !== null,
    ...(statut === "ACTIF" && { graceJusquA: null }),
  };
}

export type Decision = "creer" | "mettre-a-jour" | "ignorer";

// Une seule ligne Abonnement par utilisateur (mise à jour au réabonnement, section 9 du cahier).
// - Aucune ligne : on la crée.
// - Même abonnement Stripe : on le met à jour (toujours, c'est son état actuel chez Stripe).
// - Autre abonnement Stripe : le nouveau ne remplace l'ancien que s'il est ouvert (actif, en retard,
//   impayé). Ainsi, un événement en retard d'un ANCIEN abonnement annulé (ou d'une tentative
//   incomplète) n'efface pas le réabonnement actif. #78 garantit qu'il n'y a qu'un abonnement ouvert
//   à la fois par client.
export function decisionEnregistrement(
  existant: Pick<Abonnement, "stripeSubscriptionId"> | null,
  entrant: Pick<DonneesAbonnement, "stripeSubscriptionId" | "statut">,
): Decision {
  if (!existant) return "creer";
  if (existant.stripeSubscriptionId === entrant.stripeSubscriptionId) return "mettre-a-jour";
  return STATUTS_FERMES.has(entrant.statut) ? "ignorer" : "mettre-a-jour";
}

// Abonnement d'une facture (null pour une facture qui ne vient pas d'un abonnement).
// Depuis la version d'API 2025-03-31 : invoice.parent.subscription_details.subscription.
export function abonnementDeFacture(facture: FactureLue): string | null {
  const abonnement = facture.parent?.subscription_details?.subscription;
  if (!abonnement) return null;
  return typeof abonnement === "string" ? abonnement : abonnement.id;
}

// Première facture d'un abonnement : notre reçu prend sa variante de bienvenue. Les renouvellements
// (subscription_cycle) reçoivent le reçu ordinaire.
export function estPremiereFacture(facture: Pick<FactureLue, "billing_reason">): boolean {
  return facture.billing_reason === "subscription_create";
}
