// Validation et normalisation d'une adresse de livraison (RM-03, US-06, US-25).
// Module PUR (pas de « server-only ») : testé par Vitest et utilisé par les server actions
// des adresses (#51) et de la commande (#59), qui revalident toujours côté serveur.
//
// Champs du formulaire ChampsAdresse : prenom, nom (destinataire), numeroCivique, rue, ville,
// codePostal et telephone (facultatif). Le numéro civique et la rue forment Adresse.ligne1.

import { z } from "zod";

export const VILLE_LIVRAISON = "Lebel-sur-Quévillon";
export const CODE_POSTAL_LIVRAISON = "J0Y 1X0";
export const MESSAGE_HORS_ZONE =
  "Seules les commandes locales sont acceptées, nous sommes désolés des inconvénients.";

// ─── Normalisation ───────────────────────────────────────────────────────────

// « j0y1x0 », « J0Y 1X0 », « j0y  1x0 » → « J0Y 1X0 ». null si ce n'est pas un code postal canadien.
export function normaliserCodePostal(valeur: string): string | null {
  const compact = valeur.replace(/\s+/g, "").toUpperCase();
  if (!/^[A-Z]\d[A-Z]\d[A-Z]\d$/.test(compact)) return null;
  return `${compact.slice(0, 3)} ${compact.slice(3)}`;
}

// Compare sans tenir compte de la casse, des accents ni des espaces et tirets :
// « lebel sur quevillon », « LEBEL-SUR-QUÉVILLON » → vrai.
export function estVilleDeLivraison(valeur: string): boolean {
  const simplifier = (texte: string) =>
    texte
      .normalize("NFD")
      .replace(/\p{M}/gu, "") // retire les accents
      .toLowerCase()
      .replace(/[\s-]+/g, "-")
      .replace(/^-|-$/g, "");
  return simplifier(valeur) === simplifier(VILLE_LIVRAISON);
}

// Accepte « 819-555-0123 », « (819) 555 0123 », « 819.555.0123 », « 8195550123 », « +1 819 555-0123 ».
// Renvoie « 819-555-0123 », ou null si ce n'est pas un numéro nord-américain de 10 chiffres.
export function normaliserTelephone(valeur: string): string | null {
  if (!/^[\d\s().+-]+$/.test(valeur)) return null;
  let chiffres = valeur.replace(/\D/g, "");
  if (chiffres.length === 11 && chiffres.startsWith("1")) chiffres = chiffres.slice(1);
  if (chiffres.length !== 10) return null;
  return `${chiffres.slice(0, 3)}-${chiffres.slice(3, 6)}-${chiffres.slice(6)}`;
}

// ─── Schéma Zod ──────────────────────────────────────────────────────────────

// Texte requis : espaces au début et à la fin retirés, espaces multiples réduits à un seul.
// « feminin » accorde le message : « La rue est requise. »
// Aussi utilisé par les informations personnelles (src/lib/validation/infos-personnelles.ts, US-26).
export const texteRequis = (libelle: string, longueurMax: number, feminin = false) => {
  const requis = `${libelle} est ${feminin ? "requise" : "requis"}.`;
  return z
    .string({ error: requis })
    .transform((texte) => texte.trim().replace(/\s+/g, " "))
    .pipe(
      z
        .string()
        .min(1, requis)
        .max(longueurMax, `${libelle} ne doit pas dépasser ${longueurMax} caractères.`),
    );
};

// Téléphone facultatif : champ absent ou vide → null; sinon 10 chiffres, enregistré « 819-555-0123 ».
// Aussi utilisé par les informations personnelles (Utilisateur.telephone, US-26).
export const telephoneFacultatif = z
  .string()
  .optional()
  .transform((valeur, contexte) => {
    const texte = valeur?.trim() ?? "";
    if (texte === "") return null;
    const normalise = normaliserTelephone(texte);
    if (normalise === null) {
      contexte.addIssue({ code: "custom", message: "Le téléphone doit contenir 10 chiffres (ex. 819-555-0123)." });
      return z.NEVER;
    }
    return normalise;
  });

export const schemaAdresse = z
  .object({
    prenom: texteRequis("Le prénom", 50),
    nom: texteRequis("Le nom", 50),
    // Chiffres, suivis au besoin d'une lettre avec ou sans tiret : « 15 », « 15A », « 1234-B »
    numeroCivique: texteRequis("Le numéro civique", 10)
      .refine((numero) => /^\d+(-?[A-Za-z])?$/.test(numero), "Le numéro civique est invalide (ex. 15 ou 15A).")
      .transform((numero) => numero.toUpperCase()),
    rue: texteRequis("La rue", 100, true),
    ville: texteRequis("La ville", 100, true)
      .refine(estVilleDeLivraison, MESSAGE_HORS_ZONE)
      .transform(() => VILLE_LIVRAISON),
    codePostal: texteRequis("Le code postal", 10)
      .transform((valeur, contexte) => {
        const normalise = normaliserCodePostal(valeur);
        if (normalise === null) {
          contexte.addIssue({ code: "custom", message: "Le code postal est invalide (ex. J0Y 1X0)." });
          return z.NEVER;
        }
        return normalise;
      })
      .refine((codePostal) => codePostal === CODE_POSTAL_LIVRAISON, MESSAGE_HORS_ZONE),
    telephone: telephoneFacultatif,
  })
  // Forme enregistrée dans Adresse : le numéro civique et la rue forment ligne1
  .transform(({ numeroCivique, rue, ...reste }) => ({ ...reste, ligne1: `${numeroCivique} ${rue}` }));

export type AdresseValidee = z.output<typeof schemaAdresse>;

export type ResultatValidationAdresse =
  | { succes: true; adresse: AdresseValidee }
  | { succes: false; erreurs: Partial<Record<string, string[]>> };

// Valide les champs d'un formulaire d'adresse (FormData ou objet). Les erreurs sont groupées par
// champ pour être affichées dans la boîte de messages du formulaire.
export function validerAdresse(donnees: FormData | Record<string, unknown>): ResultatValidationAdresse {
  const objet = donnees instanceof FormData ? Object.fromEntries(donnees) : donnees;
  const resultat = schemaAdresse.safeParse(objet);
  if (resultat.success) return { succes: true, adresse: resultat.data };
  return { succes: false, erreurs: z.flattenError(resultat.error).fieldErrors };
}

// ─── Adresse par défaut (US-25) ──────────────────────────────────────────────

// Après la suppression de l'adresse par défaut : la plus récente des adresses restantes la remplace,
// pour qu'il y ait toujours une adresse par défaut tant qu'il en reste une. null s'il n'en reste aucune.
export function adresseApresSuppression(restantes: { id: string; creeLe: Date }[]): string | null {
  let plusRecente: { id: string; creeLe: Date } | null = null;
  for (const adresse of restantes) {
    if (!plusRecente || adresse.creeLe > plusRecente.creeLe) plusRecente = adresse;
  }
  return plusRecente?.id ?? null;
}
