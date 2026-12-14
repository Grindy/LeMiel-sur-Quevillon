// Paramètres d'adresse de /amis-du-rucher (#174, critère A6) : ?abonnement=…&session_id=…. Les
// retours du paiement d'une commande ont leurs propres schémas (pages /paiement/succes et
// /paiement/annule, #182, src/lib/validation/paiement.ts).
// Module PUR : testé par Vitest.
//
// Un paramètre absent, répété (?a=1&a=2 donne un tableau) ou invalide devient undefined : la page
// s'affiche sans la popup ou le détail plutôt qu'avec une erreur. Il ne sert jamais à lire la BD
// ni Stripe sans être validé.

import { z } from "zod";

type Parametre = string | string[] | undefined;

// Un seul paramètre de ce nom, sinon undefined
function unique(valeur: Parametre): string | undefined {
  return typeof valeur === "string" ? valeur : undefined;
}

// Identifiant d'une session Stripe Checkout (cs_test_… en mode test, cs_live_… en mode réel)
export const schemaSessionStripe = z.string().regex(/^cs_(test|live)_[A-Za-z0-9]{1,200}$/);

const schemaRetourAbonnement = z.object({
  abonnement: z.enum(["succes", "abandon"]).optional().catch(undefined),
  session_id: schemaSessionStripe.optional().catch(undefined),
});

export type RetourAbonnement = z.output<typeof schemaRetourAbonnement>;

// Retour de Stripe Checkout sur /amis-du-rucher (#78)
export function lireRetourAbonnement(parametres: {
  abonnement?: Parametre;
  session_id?: Parametre;
}): RetourAbonnement {
  return schemaRetourAbonnement.parse({
    abonnement: unique(parametres.abonnement),
    session_id: unique(parametres.session_id),
  });
}
