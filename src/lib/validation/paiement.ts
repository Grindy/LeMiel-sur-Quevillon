// Paramètres d'URL des pages de retour de Stripe (#182). Module PUR, testé par Vitest.
// Un paramètre absent, répété (tableau) ou modifié à la main est refusé : la page l'explique au client
// sans interroger la BD ni Stripe.

import { z } from "zod";

// /paiement/succes?session_id=cs_test_… ({CHECKOUT_SESSION_ID} remplacé par Stripe)
export const schemaRetourSucces = z.object({
  session_id: z.string().max(255).regex(/^cs_(test|live)_[A-Za-z0-9]+$/),
});

// /paiement/annule?commande=12 : numéro de commande, borné pour rester un Int de PostgreSQL
export const schemaRetourAnnule = z.object({
  commande: z
    .string()
    .regex(/^[1-9]\d{0,8}$/)
    .transform(Number),
});
