"use server";

// Actions de l'espace administrateur — VIDES pour l'instant (branche CRUD : #42 à #47, #86).
// Chaque action devra vérifier le rôle ADMINISTRATEUR côté serveur (RM-08).

import { ACTION_A_VENIR, type EtatAction } from "./etat";

// Champs : nom, prixUnitaire, format, quantiteDisponible, saison, annee, description, image,
// appliquerTaxes, publier
export async function creerProduit(_etat: EtatAction, formData: FormData): Promise<EtatAction> {
  void formData;
  return ACTION_A_VENIR;
}

// Mêmes champs + « produitId »
export async function modifierProduit(_etat: EtatAction, formData: FormData): Promise<EtatAction> {
  void formData;
  return ACTION_A_VENIR;
}

// Champ « annee » (refuser une année future ou antérieure à 2026, US-16)
export async function produireRapport(_etat: EtatAction, formData: FormData): Promise<EtatAction> {
  void formData;
  return ACTION_A_VENIR;
}
