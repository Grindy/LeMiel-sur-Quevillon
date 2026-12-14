// Validation d'un produit saisi dans l'espace administrateur (US-08, US-09).
// Module PUR (pas de « server-only ») : testé par Vitest et utilisé par les server actions
// creerProduit / modifierProduit (#44), qui revalident toujours côté serveur (RM-08, RM-12).
//
// Champs du formulaire FormulaireProduit : nom, saison, prixUnitaire (en dollars), annee, format,
// quantiteDisponible, description, appliquerTaxes et publier (cases à cocher), produitId (modification).
// L'image est traitée à part (#45).

import type { Saison } from "@prisma/client";
import { z } from "zod";
import { anneeCivile } from "@/lib/taxes";

export const ANNEE_MINIMALE = 2020;
export const LONGUEUR_MAX = { nom: 80, format: 30, description: 2000 } as const;
// Maximums réalistes, loin sous la limite des colonnes Int de la BD (2 147 483 647) : au-delà, Prisma
// refuserait la valeur sans que le formulaire puisse dire quel champ corriger
export const QUANTITE_MAX_PRODUIT = 1_000_000;
export const PRIX_MAX_EN_CENTS = 10_000_000; // 100 000 $
const SAISONS = ["PRINTEMPS", "ETE", "AUTOMNE", "HIVER"] as const satisfies readonly Saison[];

export type ModeProduit = "creation" | "modification";

// ─── Conversions ─────────────────────────────────────────────────────────────

// « 13 », « 13.5 », « 13,50 » → 1350 cents. null si le texte n'est pas un montant positif
// d'au plus deux décimales. Conversion en texte : aucune erreur de virgule flottante.
export function dollarsEnCents(valeur: string): number | null {
  const correspondance = /^(\d+)(?:[.,](\d{1,2}))?$/.exec(valeur.trim());
  if (!correspondance) return null;
  const [, dollars, decimales = ""] = correspondance;
  return Number(dollars) * 100 + Number(decimales.padEnd(2, "0"));
}

// ─── Schéma Zod ──────────────────────────────────────────────────────────────

// Texte requis : espaces au début et à la fin retirés. La description garde ses sauts de ligne.
const texteRequis = (libelle: string, longueurMax: number, feminin = false) => {
  const requis = `${libelle} est ${feminin ? "requise" : "requis"}.`;
  return z
    .string({ error: requis })
    .transform((texte) => texte.trim())
    .pipe(
      z
        .string()
        .min(1, requis)
        .max(longueurMax, `${libelle} ne doit pas dépasser ${longueurMax} caractères.`),
    );
};

// Nombre entier saisi dans un champ texte (FormData), entre min et max inclus.
const entier = (libelle: string, min: number, max: number, messageMin: string, messageMax = messageMin) =>
  z
    .string({ error: `${libelle} est requise.` })
    .transform((texte) => texte.trim())
    .pipe(
      z
        .string()
        .min(1, `${libelle} est requise.`)
        .regex(/^\d+(\.0+)?$/, `${libelle} doit être un nombre entier.`)
        .transform(Number)
        .pipe(z.number().min(min, messageMin).max(max, messageMax)),
    );

// Case à cocher : présente (« on ») si cochée, absente si décochée.
// Une case absente vaut donc « non » : le défaut « taxable » vient de la case cochée d'avance (US-08).
const caseACocher = z
  .string()
  .optional()
  .transform((valeur) => valeur !== undefined && valeur !== "");

export function schemaProduit(mode: ModeProduit, maintenant: Date = new Date()) {
  const anneeEnCours = anneeCivile(maintenant);
  // Création : au moins 1 exemplaire (US-08). Modification : 0 permis (stock épuisé).
  const quantiteMin = mode === "creation" ? 1 : 0;

  const champs = z.object({
    nom: texteRequis("Le nom", LONGUEUR_MAX.nom),
    description: texteRequis("La description", LONGUEUR_MAX.description, true),
    format: texteRequis("Le format", LONGUEUR_MAX.format),
    prixUnitaire: z
      .string({ error: "Le prix unitaire est requis." })
      .transform((valeur, contexte) => {
        if (valeur.trim() === "") {
          contexte.addIssue({ code: "custom", message: "Le prix unitaire est requis." });
          return z.NEVER;
        }
        const cents = dollarsEnCents(valeur);
        if (cents === null || cents === 0) {
          contexte.addIssue({
            code: "custom",
            message: "Le prix unitaire doit être un montant supérieur à 0 $, avec au plus deux décimales (ex. 13,50).",
          });
          return z.NEVER;
        }
        if (cents > PRIX_MAX_EN_CENTS) {
          contexte.addIssue({ code: "custom", message: "Le prix unitaire ne doit pas dépasser 100 000 $." });
          return z.NEVER;
        }
        return cents;
      }),
    quantiteDisponible: entier(
      "La quantité disponible",
      quantiteMin,
      QUANTITE_MAX_PRODUIT,
      mode === "creation"
        ? "La quantité disponible doit être d'au moins 1."
        : "La quantité disponible ne peut pas être négative.",
      "La quantité disponible ne doit pas dépasser 1 000 000.",
    ),
    saison: z.enum(SAISONS, { error: "La saison est invalide." }),
    annee: entier(
      "L'année",
      ANNEE_MINIMALE,
      anneeEnCours,
      `L'année doit être entre ${ANNEE_MINIMALE} et ${anneeEnCours}.`,
    ),
    appliquerTaxes: caseACocher,
    publier: caseACocher,
  });

  // Forme utilisée par les server actions : montants en cents et statut de taxe de l'énumération
  const versProduit = ({ prixUnitaire, appliquerTaxes, ...reste }: z.output<typeof champs>) => ({
    ...reste,
    prixEnCents: prixUnitaire,
    statutTaxe: appliquerTaxes ? ("TAXABLE" as const) : ("NON_TAXABLE" as const),
  });

  if (mode === "creation") return champs.transform(versProduit);
  return champs
    .extend({ produitId: z.string({ error: "Le produit à modifier est introuvable." }).trim().min(1, "Le produit à modifier est introuvable.") })
    .transform(({ produitId, ...reste }) => ({ produitId, ...versProduit(reste) }));
}

export type ProduitValide = z.output<ReturnType<typeof schemaProduit>>;

export type ResultatValidationProduit =
  | { succes: true; produit: ProduitValide }
  | { succes: false; erreurs: Partial<Record<string, string[]>> };

// Valide un formulaire produit (FormData ou objet); erreurs groupées par champ.
export function validerProduit(
  donnees: FormData | Record<string, unknown>,
  mode: ModeProduit,
  maintenant: Date = new Date(),
): ResultatValidationProduit {
  const objet = donnees instanceof FormData ? Object.fromEntries(donnees) : donnees;
  const resultat = schemaProduit(mode, maintenant).safeParse(objet);
  if (resultat.success) return { succes: true, produit: resultat.data };
  return { succes: false, erreurs: z.flattenError(resultat.error).fieldErrors };
}

// ─── Photo du produit (#45) ──────────────────────────────────────────────────

export const TYPES_IMAGE = ["image/jpeg", "image/png", "image/webp"] as const;
// 4 Mo. Doit rester sous la limite des server actions (5 Mo, next.config.ts) et sous celle de Vercel
// (4,5 Mo par requête, photo + autres champs). Aussi vérifiée dans le navigateur (FormulaireProduit) :
// un envoi plus lourd est refusé avant d'atteindre l'action, qui ne pourrait pas répondre.
export const TAILLE_MAX_IMAGE = 4 * 1024 * 1024;

export type ResultatImage = { succes: true; image: File | null } | { succes: false; erreur: string };

// Champ « image » du formulaire. Aucun fichier choisi (champ absent ou fichier vide) → image: null :
// le produit garde sa photo actuelle (modification) ou n'en a pas (création).
export function validerImage(valeur: FormDataEntryValue | null | undefined): ResultatImage {
  if (!(valeur instanceof File) || valeur.size === 0) return { succes: true, image: null };
  if (!(TYPES_IMAGE as readonly string[]).includes(valeur.type)) {
    return { succes: false, erreur: "La photo doit être une image JPEG, PNG ou WebP." };
  }
  if (valeur.size > TAILLE_MAX_IMAGE) {
    return { succes: false, erreur: "La photo ne doit pas dépasser 4 Mo." };
  }
  return { succes: true, image: valeur };
}
