// Règles du panier (US-02 #53, US-10 #54, RM-11).
// Module PUR (pas de « server-only ») : testé par Vitest et utilisé par src/lib/actions/panier.ts.
// Le panier ne réserve pas le stock : la réservation se fait à la création de la commande (RM-01, #59).
// Une fois la commande créée, les exemplaires réservés par le client restent à lui : ils comptent dans
// son stock disponible (reserveParLeClient), puisqu'un nouveau « Payer » les libère avant de réserver.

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
// produit introuvable ou en brouillon → refusé; rien de disponible → refusé; plus que le disponible → refusé.
// Disponible = stock publié + exemplaires déjà réservés par les commandes EN_ATTENTE du client (#59) :
// s'il a réservé le dernier exemplaire, le produit est EPUISE mais ses exemplaires restent à lui.
export function verifierQuantitePanier(
  produit: ProduitStock | null,
  quantiteVoulue: number,
  reserveParLeClient = 0,
): ResultatQuantite {
  if (!produit || produit.statut === "BROUILLON") {
    return { succes: false, message: MESSAGE_PRODUIT_INDISPONIBLE };
  }
  const disponible = stockDisponiblePourClient(produit, reserveParLeClient);
  if (disponible <= 0) return { succes: false, message: MESSAGE_PRODUIT_INDISPONIBLE };
  if (quantiteVoulue > disponible) {
    return { succes: false, message: MESSAGE_STOCK_DEPASSE };
  }
  return { succes: true, quantite: quantiteVoulue };
}

// Stock que le client peut mettre dans son panier : stock publié + ce qu'il a déjà réservé (#59)
export function stockDisponiblePourClient(produit: ProduitStock, reserveParLeClient = 0): number {
  const stockPublie = produit.statut === "EN_STOCK" ? produit.quantiteDisponible : 0;
  return stockPublie + reserveParLeClient;
}

// Exemplaires que le client peut encore ajouter depuis le catalogue (#140) : son stock disponible
// moins ce qu'il a déjà dans son panier. 0 → bouton « +🛒 » et sélecteur désactivés pour lui.
// La vérification de ajouterAuPanier reste en place (deux onglets, stock changé entre-temps).
export function quantiteRestanteAAjouter(
  produit: ProduitStock,
  dansLePanier: number,
  reserveParLeClient = 0,
): number {
  return Math.max(0, stockDisponiblePourClient(produit, reserveParLeClient) - dansLePanier);
}
