// Schémas des codes promo (#174; US-19, #99, RM-10). Module PUR : testé par Vitest
// (src/lib/code-promo.test.ts). Les règles d'un code saisi au panier (expiré, épuisé, réservé aux
// Amis) restent dans src/lib/code-promo.ts : elles dépendent de la BD, pas seulement de la saisie.

import { z } from "zod";
import { finDeJourneeQuebec, normaliserCode } from "@/lib/code-promo";
import { caseACocher, entierEnTexte } from "./commun";

const MESSAGE_FORMAT = "Le code doit contenir de 3 à 30 lettres ou chiffres (tirets permis), sans espace.";
const MESSAGE_POURCENTAGE = "Le rabais doit être un nombre entier de 1 à 100 %.";
const MESSAGE_DATE = "La date d'expiration est invalide.";
const MESSAGE_UTILISATIONS = "Le nombre maximal d'utilisations doit être un entier positif (vide = illimité).";

// Code saisi : espaces retirés, mis en majuscules (« amis10 » = « AMIS10 »), format vérifié
export const schemaSaisieCode = z.unknown().transform(normaliserCode).pipe(z.string(MESSAGE_FORMAT));

// « Créer un code promo » de /admin (#99) : le code expire à la fin du jour choisi, heure du Québec
export function schemaCodePromo(maintenant: Date) {
  return z.object({
    code: schemaSaisieCode,
    pourcentage: entierEnTexte(1, 100, MESSAGE_POURCENTAGE),
    expireLe: z
      .string(MESSAGE_DATE)
      .transform((texte, contexte) => {
        const date = finDeJourneeQuebec(texte);
        if (!date) {
          contexte.addIssue({ code: "custom", message: MESSAGE_DATE });
          return z.NEVER;
        }
        return date;
      })
      .refine((date) => date > maintenant, "La date d'expiration doit être dans le futur."),
    // Champ vide (ou absent) = illimité
    utilisationsMax: z.preprocess(
      (valeur) => (valeur === "" || valeur === null ? undefined : valeur),
      entierEnTexte(1, 999_999_999, MESSAGE_UTILISATIONS)
        .optional()
        .transform((valeur) => valeur ?? null),
    ),
    reserveAmis: z.preprocess((valeur) => (valeur === null ? undefined : valeur), caseACocher),
  });
}

export type DonneesCodePromo = z.output<ReturnType<typeof schemaCodePromo>>;

export type ResultatValidationCode =
  | { ok: true; donnees: DonneesCodePromo }
  | { ok: false; erreurs: Partial<Record<keyof DonneesCodePromo, string[]>> };

export function validerCodePromo(
  champs: { code: unknown; pourcentage: unknown; expireLe: unknown; utilisationsMax: unknown; reserveAmis: unknown },
  maintenant: Date = new Date(),
): ResultatValidationCode {
  const resultat = schemaCodePromo(maintenant).safeParse(champs);
  if (resultat.success) return { ok: true, donnees: resultat.data };
  return { ok: false, erreurs: z.flattenError(resultat.error).fieldErrors };
}
