// Codes promo (US-19, #99 à #102; RM-06, RM-10).
// Module PUR (pas de « server-only », pas d'accès à la BD) : testé par Vitest et utilisé par les
// actions du panier, de la commande et de l'administration.
//
// RM-10 : un code a un pourcentage de rabais, une date d'expiration et un nombre maximal
// d'utilisations; un seul code par commande. RM-06 : un code réservé ne sert qu'à un Ami du Rûcher
// valide (abonnement actif ou en période de grâce). Le rabais s'applique sur chaque ligne avant les
// taxes (calculerLigne, src/lib/taxes.ts).

import type { CodePromo } from "@prisma/client";

// Messages du cahier (section 11.6 et critères de US-19), affichés sous le bouton « Appliquer »
export const MESSAGE_CODE_INVALIDE = "Code invalide.";
export const MESSAGE_CODE_EXPIRE = "Ce code a expiré.";
export const MESSAGE_CODE_EPUISE = "Ce code n'est plus disponible.";
export const MESSAGE_CODE_RESERVE = "Seuls les Amis du Rûcher peuvent bénéficier de ce code.";
export const MESSAGE_CODE_DEJA_APPLIQUE =
  "Un code promo est déjà appliqué à votre panier : un seul code par commande. Retirez-le pour en utiliser un autre.";
export const MESSAGE_CODE_CONNEXION = "Connectez-vous pour utiliser un code promo.";

// Format d'un code : lettres et chiffres (tirets et soulignés permis), 3 à 30 caractères.
// La saisie est mise en majuscules : « amis10 » et « AMIS10 » sont le même code.
const FORMAT_CODE = /^[A-Z0-9][A-Z0-9_-]{2,29}$/;

export function normaliserCode(saisie: unknown): string | null {
  if (typeof saisie !== "string") return null;
  const code = saisie.trim().toUpperCase();
  return FORMAT_CODE.test(code) ? code : null;
}

export type CodeAVerifier = Pick<
  CodePromo,
  "pourcentage" | "expireLe" | "utilisationsMax" | "utilisations" | "reserveAmis" | "actif"
>;

export type ResultatCode = { succes: true; pourcentage: number } | { succes: false; message: string };

// Vérification d'un code, dans l'ordre des messages du cahier : introuvable ou désactivé, expiré,
// épuisé, réservé aux Amis. enCours : utilisations pas encore comptées (commandes EN_ATTENTE d'autres
// clients avec ce code, #101) : elles réservent une utilisation jusqu'au paiement ou à l'annulation.
export function verifierCodePromo(
  code: CodeAVerifier | null,
  { estAmi, maintenant = new Date(), enCours = 0 }: { estAmi: boolean; maintenant?: Date; enCours?: number },
): ResultatCode {
  if (!code || !code.actif) return { succes: false, message: MESSAGE_CODE_INVALIDE };
  if (code.expireLe <= maintenant) return { succes: false, message: MESSAGE_CODE_EXPIRE };
  if (code.utilisationsMax !== null && code.utilisations + enCours >= code.utilisationsMax) {
    return { succes: false, message: MESSAGE_CODE_EPUISE };
  }
  if (code.reserveAmis && !estAmi) return { succes: false, message: MESSAGE_CODE_RESERVE };
  return { succes: true, pourcentage: code.pourcentage };
}

// Utilisations comptées au-delà du maximum (revue #164). Rare, mais possible : une commande payée
// après son annulation (2e « Payer » pendant que l'onglet de Stripe était encore ouvert) ou à la
// toute dernière seconde de sa réservation ne compte plus dans utilisationsEnCours, et un autre
// client a pu prendre la dernière utilisation entre-temps. Le client a payé le prix affiché avec le
// rabais : l'utilisation est comptée quand même (le compteur reste exact) et journalisée.
export function utilisationsDepassees(code: Pick<CodePromo, "utilisations" | "utilisationsMax">): boolean {
  return code.utilisationsMax !== null && code.utilisations > code.utilisationsMax;
}

// ─── Création d'un code par l'administrateur (#99) ──────────────────────────

export type DonneesCodePromo = {
  code: string;
  pourcentage: number;
  expireLe: Date;
  utilisationsMax: number | null;
  reserveAmis: boolean;
};

export type ResultatValidationCode =
  | { ok: true; donnees: DonneesCodePromo }
  | { ok: false; erreurs: Partial<Record<keyof DonneesCodePromo, string>> };

// Date « AAAA-MM-JJ » du champ de type date : le code expire à la FIN de cette journée, heure du
// Québec (23 h 59 min 59 s). Le décalage avec UTC change avec l'heure avancée (UTC−5 en hiver,
// UTC−4 en été) : il est lu avec Intl pour le fuseau America/Toronto (même heure que
// Lebel-sur-Quévillon). Date impossible (ex. 2026-02-31) : null.
export function finDeJourneeQuebec(date: string): Date | null {
  const correspondance = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (!correspondance) return null;
  const [annee, mois, jour] = correspondance.slice(1).map(Number);
  const verif = new Date(Date.UTC(annee, mois - 1, jour));
  if (verif.getUTCFullYear() !== annee || verif.getUTCMonth() !== mois - 1 || verif.getUTCDate() !== jour) return null;

  // Minuit du lendemain à l'heure du Québec, moins une seconde
  const lendemainUtc = Date.UTC(annee, mois - 1, jour + 1);
  const decalageMin = decalageToronto(new Date(lendemainUtc + 5 * 60 * 60 * 1000));
  return new Date(lendemainUtc + decalageMin * 60_000 - 1000);
}

// Minutes à ajouter à l'heure de Toronto pour obtenir l'heure UTC (300 en hiver, 240 en été)
function decalageToronto(moment: Date): number {
  const nom =
    new Intl.DateTimeFormat("en-CA", { timeZone: "America/Toronto", timeZoneName: "shortOffset" })
      .formatToParts(moment)
      .find((p) => p.type === "timeZoneName")?.value ?? "GMT-5"; // ex. « GMT-4 »
  return -Number(/GMT([+-]\d+)/.exec(nom)?.[1] ?? -5) * 60;
}

export function validerCodePromo(
  champs: {
    code: unknown;
    pourcentage: unknown;
    expireLe: unknown;
    utilisationsMax: unknown;
    reserveAmis: unknown;
  },
  maintenant: Date = new Date(),
): ResultatValidationCode {
  const erreurs: Partial<Record<keyof DonneesCodePromo, string>> = {};

  const code = normaliserCode(champs.code);
  if (!code) erreurs.code = "Le code doit contenir de 3 à 30 lettres ou chiffres (tirets permis), sans espace.";

  const pourcentage = Number(champs.pourcentage);
  if (champs.pourcentage === "" || !Number.isInteger(pourcentage) || pourcentage < 1 || pourcentage > 100) {
    erreurs.pourcentage = "Le rabais doit être un nombre entier de 1 à 100 %.";
  }

  const expireLe = typeof champs.expireLe === "string" ? finDeJourneeQuebec(champs.expireLe) : null;
  if (!expireLe) erreurs.expireLe = "La date d'expiration est invalide.";
  else if (expireLe <= maintenant) erreurs.expireLe = "La date d'expiration doit être dans le futur.";

  let utilisationsMax: number | null = null;
  if (typeof champs.utilisationsMax === "string" && champs.utilisationsMax.trim() !== "") {
    utilisationsMax = Number(champs.utilisationsMax);
    if (!Number.isInteger(utilisationsMax) || utilisationsMax < 1) {
      erreurs.utilisationsMax = "Le nombre maximal d'utilisations doit être un entier positif (vide = illimité).";
    }
  }

  if (Object.keys(erreurs).length > 0 || !code || !expireLe) return { ok: false, erreurs };
  return {
    ok: true,
    donnees: {
      code,
      pourcentage,
      expireLe,
      utilisationsMax,
      reserveAmis: champs.reserveAmis === "on" || champs.reserveAmis === true,
    },
  };
}
