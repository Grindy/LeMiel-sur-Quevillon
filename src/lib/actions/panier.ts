"use server";

// Actions du panier — VIDES pour l'instant (branche CRUD : #53, #54, #100).
// Rappel : le prix est toujours recalculé côté serveur (RM-12), le stock vérifié (RM-01, RM-11).

import { ACTION_A_VENIR, type EtatAction } from "./etat";

// Formulaire d'une card du catalogue : champs « produitId » et « quantite »
export async function ajouterAuPanier(_etat: EtatAction, formData: FormData): Promise<EtatAction> {
  void formData;
  return ACTION_A_VENIR;
}

// Appelée par le sélecteur de quantité d'une ligne du panier
export async function changerQuantite(produitId: string, quantite: number): Promise<EtatAction> {
  void produitId;
  void quantite;
  return ACTION_A_VENIR;
}

// Formulaire « Vous avez un code promo? » : champ « code » (RM-06, RM-10).
// Le code valide est enregistré dans Panier.codePromoId (un seul code à la fois, US-19),
// puis recopié dans Commande.codePromoId au paiement.
export async function appliquerCodePromo(_etat: EtatAction, formData: FormData): Promise<EtatAction> {
  void formData;
  return ACTION_A_VENIR;
}
