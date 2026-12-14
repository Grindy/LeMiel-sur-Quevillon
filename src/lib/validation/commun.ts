// Schémas Zod partagés par les server actions et les pages (#174, critères A3 et A6).
// Module PUR (pas de « server-only ») : testé par Vitest.
//
// Règle : toute donnée qui vient du navigateur (FormData, argument d'une action, paramètre d'adresse)
// passe par un schéma avec safeParse avant d'être utilisée. Jamais de Number() directement sur une
// saisie : Number("") vaut 0, Number(" 1e3 ") vaut 1000 et Number("0x10") vaut 16.

import { z } from "zod";

// Identifiant d'une ligne de la BD (@default(cuid()) dans prisma/schema.prisma)
export const identifiant = z.cuid({ error: "Identifiant invalide." });

// Entier positif écrit en chiffres (« 12 »), borné. Une partie décimale nulle est acceptée (« 10.0 ») :
// <input type="number"> la juge valide et l'envoie telle quelle. « 1.5 », « -1 », « 1e3 », « 0x10 »,
// « 12 » avec une espace et « » sont refusés avec le message donné.
export function entierEnTexte(min: number, max: number, message: string) {
  return z
    .string({ error: message })
    .regex(/^\d{1,9}(\.0+)?$/, message)
    .transform((texte) => Number.parseInt(texte, 10))
    .pipe(z.number().int().min(min, message).max(max, message));
}

// Case à cocher HTML : « on » si cochée, absente sinon
export const caseACocher = z
  .literal("on")
  .optional()
  .transform((valeur) => valeur === "on");

// Champs d'un formulaire en objet, pour z.strictObject. React ajoute des champs cachés « $ACTION_… »
// aux formulaires d'une server action (envoi sans JavaScript) : ils ne sont pas des saisies et sont
// retirés. Un champ répété garde sa première valeur. Objet sans prototype : un champ en trop nommé
// « constructor » ou « __proto__ » y est gardé comme les autres, donc refusé par z.strictObject.
export function champsFormulaire(formData: FormData): Record<string, FormDataEntryValue> {
  const champs: Record<string, FormDataEntryValue> = Object.create(null);
  for (const [nom, valeur] of formData) {
    if (nom.startsWith("$ACTION")) continue;
    if (!Object.hasOwn(champs, nom)) champs[nom] = valeur;
  }
  return champs;
}

// Erreurs par champ (affichées sous chaque champ par ErreurChamp). Une erreur sans champ (ex. champ en
// trop refusé par z.strictObject) est rangée sous « formulaire ».
export type ErreursChamps = Partial<Record<string, string[]>>;

export function erreursParChamp(erreur: z.ZodError): ErreursChamps {
  const { formErrors, fieldErrors } = z.flattenError(erreur);
  const erreurs: ErreursChamps = { ...fieldErrors };
  if (formErrors.length > 0) erreurs.formulaire = formErrors;
  return erreurs;
}
