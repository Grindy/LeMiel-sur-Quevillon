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
  total: number;
  attempt_count: number; // essais de paiement faits (1 au premier refus, puis à chaque relance)
  parent: { subscription_details: { subscription: string | { id: string } } | null } | null;
};

export type DonneesAbonnement = Pick<
  Abonnement,
  "stripeSubscriptionId" | "stripePriceId" | "statut" | "finPeriodeCourante" | "annuleFinPeriode"
> & { graceJusquA?: Date | null };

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
// - stripePriceId et finPeriodeCourante : depuis la version d'API 2025-03-31, la période est sur
//   chaque élément de l'abonnement (items.data[].current_period_end). Les deux viennent du MÊME
//   élément : celui du prix déjà enregistré pour cet abonnement (prixConnu), sinon le premier, celui
//   créé par la session de paiement, dont le prix est propre à chaque abonnement (#183; revue #157 :
//   un élément ajouté à la main dans Stripe ne donne pas sa date de renouvellement aux Amis).
// - annuleFinPeriode (RM-09) : annulation demandée dans le portail (cancel_at_period_end) ou à une
//   date précise (cancel_at); l'accès reste valide jusque-là.
// - graceJusquA est remis à null quand l'abonnement redevient ACTIF (US-13, critère 2); sinon il
//   n'est pas touché ici : la grâce d'un abonnement EN_RETARD est fixée par graceAFixer().
export function donneesAbonnement(abonnement: AbonnementLu, prixConnu?: string): DonneesAbonnement | null {
  const statut = statutDepuisStripe(abonnement.status);
  const elements = abonnement.items.data;
  const element = (prixConnu && elements.find((e) => e.price.id === prixConnu)) || elements[0];
  if (!statut || !element) return null;

  return {
    stripeSubscriptionId: abonnement.id,
    stripePriceId: element.price.id,
    statut,
    finPeriodeCourante: new Date(element.current_period_end * 1000),
    annuleFinPeriode: abonnement.cancel_at_period_end || abonnement.cancel_at !== null,
    ...(statut === "ACTIF" && { graceJusquA: null }),
  };
}

export type Decision = "creer" | "mettre-a-jour" | "ignorer";

// Une seule ligne Abonnement par utilisateur (mise à jour au réabonnement, section 9 du cahier).
// - Aucune ligne : on la crée, sauf pour un abonnement fermé (revue #159) : une tentative
//   incomplète annulée par « Je m'abonne! » (annulerAbonnementsIncomplets) ne crée pas de ligne
//   chez un utilisateur qui n'a jamais été abonné.
// - Même abonnement Stripe : on le met à jour (toujours, c'est son état actuel chez Stripe).
// - Autre abonnement Stripe : le nouveau ne remplace l'ancien que s'il est ouvert (actif, en retard,
//   impayé). Ainsi, un événement en retard d'un ANCIEN abonnement annulé (ou d'une tentative
//   incomplète) n'efface pas le réabonnement actif. #78 garantit qu'il n'y a qu'un abonnement ouvert
//   à la fois par client.
export function decisionEnregistrement(
  existant: Pick<Abonnement, "stripeSubscriptionId"> | null,
  entrant: Pick<DonneesAbonnement, "stripeSubscriptionId" | "statut">,
): Decision {
  if (!existant) return STATUTS_FERMES.has(entrant.statut) ? "ignorer" : "creer";
  if (existant.stripeSubscriptionId === entrant.stripeSubscriptionId) return "mettre-a-jour";
  return STATUTS_FERMES.has(entrant.statut) ? "ignorer" : "mettre-a-jour";
}

// Période de grâce de RM-05 : 7 jours, comme les relances de Stripe (Smart Retries, 1 semaine, #84)
export const DUREE_GRACE_MS = 7 * 24 * 60 * 60 * 1000;

// Grâce à enregistrer pour un abonnement EN_RETARD (RM-05, revue #159), ou undefined pour garder
// celle de la ligne. Le premier événement qui fait passer l'abonnement à EN_RETARD (souvent
// customer.subscription.updated, parfois avant invoice.payment_failed de #83) fixe la fin de la
// grâce à maintenant + 7 jours; les événements suivants du même abonnement ne la repoussent pas.
// Sans cela, estAmiDuRucher() retirait l'accès dès le premier paiement refusé (graceJusquA null).
export function graceAFixer(
  existant: Pick<Abonnement, "stripeSubscriptionId" | "graceJusquA"> | null,
  entrant: Pick<DonneesAbonnement, "stripeSubscriptionId" | "statut">,
  maintenant: Date = new Date(),
): Date | undefined {
  if (entrant.statut !== "EN_RETARD") return undefined;
  const memeAbonnement = existant?.stripeSubscriptionId === entrant.stripeSubscriptionId;
  if (memeAbonnement && existant?.graceJusquA) return undefined;
  return new Date(maintenant.getTime() + DUREE_GRACE_MS);
}

// Avis d'échec de paiement (US-13, #83) : envoyé au PREMIER refus d'un renouvellement mensuel
// (subscription_cycle, attempt_count 1) d'un abonnement maintenant EN_RETARD. Les relances de Stripe
// (Smart Retries, #84) refont invoice.payment_failed jusqu'à 8 fois en une semaine : un seul avis par
// facture. Un premier paiement refusé (subscription_create) n'envoie rien : le client est encore sur
// la page de paiement de Stripe, qui affiche le refus, et il n'est pas encore abonné.
export function avisEchecPaiement(
  facture: Pick<FactureLue, "billing_reason" | "attempt_count">,
  statut: StatutAbonnement,
): boolean {
  return facture.billing_reason === "subscription_cycle" && facture.attempt_count === 1 && statut === "EN_RETARD";
}

// Abonnement d'une facture (null pour une facture qui ne vient pas d'un abonnement).
// Depuis la version d'API 2025-03-31 : invoice.parent.subscription_details.subscription.
export function abonnementDeFacture(facture: Pick<FactureLue, "parent">): string | null {
  const abonnement = facture.parent?.subscription_details?.subscription;
  if (!abonnement) return null;
  return typeof abonnement === "string" ? abonnement : abonnement.id;
}

// Reçu à envoyer pour une facture d'abonnement payée : « bienvenue » pour la première
// (subscription_create), « renouvellement » pour le mois suivant (subscription_cycle), sinon null.
// Pas de reçu pour une facture à 0 $ (coupon, crédit) ni pour une autre raison (subscription_update :
// changement de prix ou prorata fait dans Stripe) : le reçu annoncerait à tort un renouvellement
// (revue #157). Ces cas sont journalisés par le webhook.
export function recuAbonnement(facture: Pick<FactureLue, "billing_reason" | "total">): "bienvenue" | "renouvellement" | null {
  if (facture.total <= 0) return null;
  if (facture.billing_reason === "subscription_create") return "bienvenue";
  if (facture.billing_reason === "subscription_cycle") return "renouvellement";
  return null;
}

// Paiement d'abonnement à compter dans les ventes de l'année du seuil de taxes (RM-17, #111), ou null
// s'il n'y a rien à compter (facture qui ne vient pas d'un abonnement, montant à 0 $). Le montant est
// avant taxes et après rabais (total_excluding_tax, comme le sous-total moins le rabais des
// commandes); payeLe est la date du paiement chez Stripe (status_transitions.paid_at), sinon celle de
// l'événement. Contrairement au reçu, toutes les raisons de facturation comptent (un prorata payé
// est aussi une vente).
export function paiementAbonnement(
  facture: Pick<FactureLue, "parent"> & {
    id: string;
    subtotal: number;
    total_excluding_tax: number | null;
    status_transitions: { paid_at: number | null };
  },
  evenementCree: number,
): { stripeInvoiceId: string; stripeSubscriptionId: string; montantEnCents: number; payeLe: Date } | null {
  const stripeSubscriptionId = abonnementDeFacture(facture);
  const montantEnCents = facture.total_excluding_tax ?? facture.subtotal;
  if (!stripeSubscriptionId || montantEnCents <= 0) return null;
  return {
    stripeInvoiceId: facture.id,
    stripeSubscriptionId,
    montantEnCents,
    payeLe: new Date((facture.status_transitions.paid_at ?? evenementCree) * 1000),
  };
}
