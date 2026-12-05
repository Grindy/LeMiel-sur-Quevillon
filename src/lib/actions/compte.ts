"use server";

// Inscription et connexion — VIDES pour l'instant. Seront gérées par Clerk (#38, #41).

import { ACTION_A_VENIR, type EtatAction } from "./etat";

// Champs : prenom, nom, courriel, motDePasse, confirmation
export async function inscrire(_etat: EtatAction, formData: FormData): Promise<EtatAction> {
  void formData;
  return ACTION_A_VENIR;
}

// Champs : courriel, motDePasse
export async function connecter(_etat: EtatAction, formData: FormData): Promise<EtatAction> {
  void formData;
  return ACTION_A_VENIR;
}
