// Règles du catalogue (US-01, RM-11).
// Module PUR (pas de « server-only ») : testé par Vitest et utilisé par src/lib/services/produits.ts.

import type { Prisma, StatutProduit } from "@prisma/client";

// Un produit épuisé reste affiché (badge « Produit épuisé ») pendant ce nombre de jours (RM-11)
export const JOURS_VISIBLE_EPUISE = 30;
const JOUR_MS = 24 * 60 * 60 * 1000;

// Produits visibles dans le catalogue : EN_STOCK, plus EPUISE depuis 30 jours ou moins.
// Jamais les BROUILLON, ni un EPUISE sans date d'épuisement.
export function filtreCatalogue(maintenant: Date = new Date()): Prisma.ProduitWhereInput {
  const limite = new Date(maintenant.getTime() - JOURS_VISIBLE_EPUISE * JOUR_MS);
  return {
    OR: [{ statut: "EN_STOCK" }, { statut: "EPUISE", epuiseLe: { gte: limite } }],
  };
}

// Statut et date d'épuisement d'un produit publié selon sa nouvelle quantité disponible.
// À appeler chaque fois que le stock change (modifierProduit #44, paiement RM-01, expiration RM-02).
// - quantité 0 : EPUISE; la date d'épuisement existante est conservée (le délai de 30 jours ne
//   recommence pas), sinon c'est maintenant.
// - quantité > 0 : EN_STOCK, sans date d'épuisement (réapprovisionné).
// Les brouillons ne passent pas par ici : l'appelant garde BROUILLON tant que le produit n'est pas publié.
export function etatStock(
  quantite: number,
  epuiseLeActuel: Date | null,
  maintenant: Date = new Date(),
): { statut: Exclude<StatutProduit, "BROUILLON">; epuiseLe: Date | null } {
  if (quantite <= 0) return { statut: "EPUISE", epuiseLe: epuiseLeActuel ?? maintenant };
  return { statut: "EN_STOCK", epuiseLe: null };
}

// Statut d'un produit enregistré par le formulaire de l'administrateur (#44, #46).
// Case « Publier immédiatement ce produit » décochée → BROUILLON (absent du catalogue, sans date
// d'épuisement); cochée → selon le stock (etatStock). epuiseLeActuel : null pour une création.
export function statutApresEnregistrement(
  publier: boolean,
  quantite: number,
  epuiseLeActuel: Date | null,
  maintenant: Date = new Date(),
): { statut: StatutProduit; epuiseLe: Date | null } {
  if (!publier) return { statut: "BROUILLON", epuiseLe: null };
  return etatStock(quantite, epuiseLeActuel, maintenant);
}
