// Portail client de Stripe, « Gérer mon abonnement » (US-12, #81) : fonctions PURES (pas de
// « server-only », pas d'accès à la BD ni à Stripe), testées par Vitest. La session du portail est
// créée par creerSessionPortail() (src/lib/services/abonnement.ts).

import type { Abonnement } from "@prisma/client";

// « Gérer mon abonnement » s'affiche tant que Stripe garde l'abonnement ouvert (revue #159) : ACTIF
// (même annulé pour la fin de la période, pour pouvoir le reprendre), mais aussi EN_RETARD après la
// grâce et IMPAYE. Ces deux derniers ne sont plus des Amis valides (estAmiDuRucher), mais ils
// doivent pouvoir changer leur carte, et « Je m'abonne! » leur est refusé (refusAbonnement).
export function abonnementAGerer(abonnement: Pick<Abonnement, "statut"> | null | undefined): boolean {
  return abonnement?.statut === "ACTIF" || abonnement?.statut === "EN_RETARD" || abonnement?.statut === "IMPAYE";
}

export const MESSAGE_PAIEMENT_A_REGLER =
  "Le dernier paiement de votre abonnement aux Amis du Rûcher a été refusé. Mettez votre carte à jour avec « Gérer mon abonnement » pour redevenir un Ami du Rûcher.";

// Pages qui affichent « Gérer mon abonnement » : le client y revient en quittant le portail.
// Liste fermée : la page de retour vient du navigateur, on n'accepte donc que ces adresses (sinon
// le portail pourrait renvoyer vers n'importe quel site).
export const PAGES_RETOUR_PORTAIL = ["/amis-du-rucher", "/compte"] as const;
export type PageRetourPortail = (typeof PAGES_RETOUR_PORTAIL)[number];

export function estPageRetourPortail(valeur: unknown): valeur is PageRetourPortail {
  return typeof valeur === "string" && (PAGES_RETOUR_PORTAIL as readonly string[]).includes(valeur);
}

// Adresse complète de retour (Stripe exige une URL absolue). Page inconnue : /amis-du-rucher.
export function adresseRetourPortail(origine: string, page: unknown): string {
  return `${origine}${estPageRetourPortail(page) ? page : "/amis-du-rucher"}`;
}

export const MESSAGE_AUCUN_ABONNEMENT =
  "Aucun abonnement à gérer n'a été trouvé pour ce compte. Utilisez « Je m'abonne! » pour devenir un Ami du Rûcher.";
