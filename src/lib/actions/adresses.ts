"use server";

// Actions des adresses de livraison — VIDES pour l'instant (branche CRUD : #49, #51).
// La validation Zod de l'adresse (RM-03 : Lebel-sur-Quévillon, J0Y 1X0) se fera ici.

import { ACTION_A_VENIR, type EtatAction } from "./etat";

// Champs : prenom, nom (destinataire → Adresse.prenom/nom), numeroCivique, rue (→ ligne1), ville,
// codePostal, telephone (facultatif → Adresse.telephone, chaîne vide = null)
export async function ajouterAdresse(_etat: EtatAction, formData: FormData): Promise<EtatAction> {
  void formData;
  return ACTION_A_VENIR;
}

// Mêmes champs + « adresseId »
export async function modifierAdresse(_etat: EtatAction, formData: FormData): Promise<EtatAction> {
  void formData;
  return ACTION_A_VENIR;
}

// Champ « adresseId »
export async function supprimerAdresse(_etat: EtatAction, formData: FormData): Promise<EtatAction> {
  void formData;
  return ACTION_A_VENIR;
}
