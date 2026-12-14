// Schémas des actions du panier (#174; US-02, US-10, RM-11, RM-12). Module PUR : testé par Vitest.

import { z } from "zod";
import { MESSAGE_QUANTITE_INVALIDE, QUANTITE_MAX_LIGNE } from "@/lib/panier";
import { entierEnTexte } from "./commun";

export const MESSAGE_PRODUIT_INVALIDE = "Ce produit est introuvable.";
export const MESSAGE_CHAMP_EN_TROP = "Ce formulaire contient un champ non permis.";

export const schemaProduitId = z.cuid(MESSAGE_PRODUIT_INVALIDE);

// « +🛒 » d'une card du catalogue : produitId et quantite seulement. z.strictObject refuse tout autre
// champ : un prix (« price », « prixEnCents ») ajouté au formulaire par les DevTools est refusé. Le
// prix n'est de toute façon jamais lu du navigateur (RM-12, relu dans la BD).
export const schemaAjoutPanier = z.strictObject(
  {
    produitId: schemaProduitId,
    quantite: entierEnTexte(1, QUANTITE_MAX_LIGNE, MESSAGE_QUANTITE_INVALIDE),
  },
  { error: MESSAGE_CHAMP_EN_TROP },
);

// Sélecteur de quantité d'une ligne du panier : arguments de l'action (pas un formulaire), donc un
// nombre et non un texte. 0 retire la ligne.
export const schemaChangementQuantite = z.strictObject({
  produitId: schemaProduitId,
  quantite: z
    .number(MESSAGE_QUANTITE_INVALIDE)
    .int(MESSAGE_QUANTITE_INVALIDE)
    .min(0, MESSAGE_QUANTITE_INVALIDE)
    .max(QUANTITE_MAX_LIGNE, MESSAGE_QUANTITE_INVALIDE),
});
