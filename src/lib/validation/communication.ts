// Schémas de la communication aux Amis du Rûcher (#174; US-18, #98). Module PUR : testé par Vitest
// (src/lib/communication.test.ts).

import { z } from "zod";
import { MESSAGE_MAX, SUJET_MAX, type DonneesCommunication } from "@/lib/communication";

// Sujet sur une ligne (espaces multiples réduits); message avec ses retours de ligne normalisés
// (\r\n du navigateur → \n). Une valeur qui n'est pas du texte compte comme vide.
const texte = (normaliser: (valeur: string) => string) =>
  z.unknown().transform((valeur) => (typeof valeur === "string" ? normaliser(valeur) : ""));

export const schemaCommunication = z.object({
  sujet: texte((v) => v.replace(/\s+/g, " ").trim()).pipe(
    z
      .string()
      .min(1, "Le sujet est obligatoire.")
      .max(SUJET_MAX, `Le sujet doit contenir au plus ${SUJET_MAX} caractères.`),
  ),
  message: texte((v) => v.replace(/\r\n?/g, "\n").trim()).pipe(
    z
      .string()
      .min(1, "Le message est obligatoire.")
      .max(MESSAGE_MAX, `Le message doit contenir au plus ${MESSAGE_MAX} caractères.`),
  ),
  // « Aucun code » = champ vide
  codePromoId: z.preprocess(
    (valeur) => (valeur === "" || valeur === null ? undefined : valeur),
    z
      .cuid("Ce code promo est introuvable.")
      .optional()
      .transform((valeur) => valeur ?? null),
  ),
});

// Bouton cliqué : « M'envoyer un essai » ou « Envoyer à la liste »
export const schemaModeCommunication = z.enum(["essai", "envoi"], "Action inconnue.");

export type ResultatValidationCommunication =
  | { ok: true; donnees: DonneesCommunication }
  | { ok: false; erreurs: Partial<Record<keyof DonneesCommunication, string[]>> };

export function validerCommunication(champs: {
  sujet: unknown;
  message: unknown;
  codePromoId: unknown;
}): ResultatValidationCommunication {
  const resultat = schemaCommunication.safeParse(champs);
  if (resultat.success) return { ok: true, donnees: resultat.data };
  return { ok: false, erreurs: z.flattenError(resultat.error).fieldErrors };
}
