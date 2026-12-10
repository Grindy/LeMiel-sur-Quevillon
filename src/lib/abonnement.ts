// Règle d'accès des Amis du Rûcher (RM-05, RM-06, RM-09). Fonction PURE, testée par Vitest.
//
// Un utilisateur est un Ami du Rûcher valide si son abonnement :
// - est ACTIF (y compris s'il est annulé pour la fin de la période payée : annuleFinPeriode, RM-09).
//   On se fie au statut synchronisé par les webhooks Stripe, pas à finPeriodeCourante :
//   un webhook de renouvellement en retard ne doit pas retirer l'accès;
// - ou est EN_RETARD et encore dans sa période de grâce de 7 jours (graceJusquA dans le futur, RM-05).
// IMPAYE, ANNULE et INCOMPLET ne sont jamais valides.

import type { Abonnement } from "@prisma/client";

export function estAmiDuRucher(
  abonnement: Pick<Abonnement, "statut" | "graceJusquA"> | null | undefined,
  maintenant: Date = new Date(),
): boolean {
  if (!abonnement) return false;

  switch (abonnement.statut) {
    case "ACTIF":
      return true;
    case "EN_RETARD":
      return abonnement.graceJusquA !== null && abonnement.graceJusquA > maintenant;
    default:
      return false;
  }
}
