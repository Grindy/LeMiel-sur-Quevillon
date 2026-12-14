// Schémas des boutons de l'administration (#174). Module PUR : testé par Vitest.
// Les formulaires de produit et de code promo ont leurs propres schémas (src/lib/validation/produit.ts,
// src/lib/validation/code-promo.ts).

import { z } from "zod";

// « Renvoyer » dans « Courriels non envoyés » (#154)
export const schemaRenvoiCourriels = z.object({
  commandeId: z.cuid("Commande introuvable."),
});

// « Désactiver » ou « Réactiver » un code promo (#99) : actif est la valeur voulue
export const schemaBasculeCode = z.object({
  codePromoId: z.cuid("Code promo introuvable."),
  actif: z.enum(["true", "false"], "Action inconnue.").transform((valeur) => valeur === "true"),
});
