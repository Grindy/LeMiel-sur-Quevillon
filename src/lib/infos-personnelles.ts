// Validation des informations personnelles du compte (US-26, #92) : prénom, nom et téléphone.
// Module PUR (pas de « server-only ») : testé par Vitest et utilisé par la server action
// modifierInfosPersonnelles (src/lib/actions/compte.ts), qui revalide toujours côté serveur.
// Le courriel n'est pas validé ici : il est changé et vérifié par Clerk (code envoyé à la nouvelle
// adresse), puis recopié dans Utilisateur.courriel.

import { z } from "zod";
import { telephoneFacultatif, texteRequis } from "./adresse";

export const schemaInfosPersonnelles = z.object({
  prenom: texteRequis("Le prénom", 50),
  nom: texteRequis("Le nom", 50),
  // Facultatif (décision du 2026-12-05) : vide → null; sinon 10 chiffres
  telephone: telephoneFacultatif,
});

export type InfosPersonnellesValidees = z.output<typeof schemaInfosPersonnelles>;

export type ResultatValidationInfos =
  | { succes: true; infos: InfosPersonnellesValidees }
  | { succes: false; erreurs: Partial<Record<string, string[]>> };

// Valide les champs du formulaire (FormData ou objet). Les erreurs sont groupées par champ pour être
// affichées dans la boîte de messages du formulaire.
export function validerInfosPersonnelles(
  donnees: FormData | Record<string, unknown>,
): ResultatValidationInfos {
  const objet = donnees instanceof FormData ? Object.fromEntries(donnees) : donnees;
  const resultat = schemaInfosPersonnelles.safeParse(objet);
  if (resultat.success) return { succes: true, infos: resultat.data };
  return { succes: false, erreurs: z.flattenError(resultat.error).fieldErrors };
}
