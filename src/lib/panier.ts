// Règles du panier (US-02 #53, US-10 #54, RM-11).
// Module PUR (pas de « server-only ») : testé par Vitest et utilisé par src/lib/actions/panier.ts.
// Le panier ne réserve pas le stock : la réservation se fait à la création de la commande (RM-01, #59).

import type { StatutProduit } from "@prisma/client";

export const QUANTITE_MAX_LIGNE = 99; // borne du sélecteur de quantité

export const MESSAGE_STOCK_DEPASSE =
  "Le panier ne peut contenir plus d'exemplaires du produit que le stock n'en contient.";
export const MESSAGE_PRODUIT_INDISPONIBLE = "Ce produit n'est plus offert.";
export const MESSAGE_QUANTITE_INVALIDE = "La quantité doit être un nombre entier positif.";

type ProduitStock = { statut: StatutProduit; quantiteDisponible: number };

export type ResultatQuantite = { succes: true; quantite: number } | { succes: false; message: string };

// Quantité reçue d'un formulaire ou d'un appel d'action : entier de min à QUANTITE_MAX_LIGNE.
// min = 1 pour un ajout, 0 pour un changement de quantité (0 = retirer la ligne).
export function lireQuantite(valeur: unknown, min: 0 | 1): number | null {
  const nombre = typeof valeur === "string" && valeur.trim() !== "" ? Number(valeur) : valeur;
  if (typeof nombre !== "number" || !Number.isInteger(nombre)) return null;
  if (nombre < min || nombre > QUANTITE_MAX_LIGNE) return null;
  return nombre;
}

// Vérifie la quantité totale voulue dans le panier pour un produit (RM-11, #54) :
// produit introuvable, en brouillon ou épuisé → refusé; plus que le stock → refusé.
export function verifierQuantitePanier(produit: ProduitStock | null, quantiteVoulue: number): ResultatQuantite {
  if (!produit || produit.statut !== "EN_STOCK" || produit.quantiteDisponible <= 0) {
    return { succes: false, message: MESSAGE_PRODUIT_INDISPONIBLE };
  }
  if (quantiteVoulue > produit.quantiteDisponible) {
    return { succes: false, message: MESSAGE_STOCK_DEPASSE };
  }
  return { succes: true, quantite: quantiteVoulue };
}
