// Calcul des taxes et des rabais (RM-13, RM-16), en cents, sans aucun nombre à virgule stocké.
// Fonction PURE (pas de « server-only », pas d'accès à la BD) pour être testée par Vitest.
// Elle est appelée côté serveur pour le panier, la commande et Stripe (RM-12).
//
// Règles (cahier des charges, section 3.3) :
// - TPS 5 % et TVQ 9,975 % calculées sur CHAQUE ligne, sur le montant après rabais;
// - chaque taxe est arrondie séparément au cent, demi-cent vers le haut (67,5 → 68);
// - un produit non taxable (épicerie) a toujours une TPS et une TVQ de 0 (RM-16);
// - les totaux sont la somme des lignes (RM-13).

import type { StatutTaxe } from "@prisma/client";

// Taux en cent-millièmes (5 % = 5 000 / 100 000; 9,975 % = 9 975 / 100 000) : tout le calcul se fait
// en nombres entiers, sans erreur de virgule flottante.
const CENT_MILLE = 100_000;
export const TAUX_TPS = 5_000;
export const TAUX_TVQ = 9_975;

export type LigneACalculer = {
  prixUnitaireEnCents: number;
  quantite: number;
  statutTaxe: StatutTaxe;
};

export type LigneCalculee = {
  montantEnCents: number; // prix unitaire × quantité, avant rabais
  rabaisEnCents: number;
  tpsEnCents: number;
  tvqEnCents: number;
  totalEnCents: number; // montant − rabais + TPS + TVQ
};

export type Totaux = {
  sousTotalEnCents: number; // somme des montants avant rabais
  rabaisEnCents: number;
  tpsEnCents: number;
  tvqEnCents: number;
  totalEnCents: number;
};

export type OptionsCalcul = {
  // Pourcentage du code promo (CodePromo.pourcentage, 0 à 100). 0 par défaut : aucun rabais (US-19).
  pourcentageRabais?: number;
  // false tant que le seuil de 30 000 $ de ventes n'est pas dépassé (RM-17, déterminé par #89).
  // true par défaut : la fonction applique les taxes, l'appelant décide du seuil.
  percevoirTaxes?: boolean;
};

// numerateur / denominateur arrondi à l'entier, demi vers le haut (entiers positifs ou nuls).
// Ex. 1350 × 5 000 / 100 000 = 67,5 → 68; 800 × 9 975 / 100 000 = 79,8 → 80.
export function arrondirFraction(numerateur: number, denominateur: number): number {
  return Math.floor((2 * numerateur + denominateur) / (2 * denominateur));
}

export function calculerLigne(ligne: LigneACalculer, options: OptionsCalcul = {}): LigneCalculee {
  const { pourcentageRabais = 0, percevoirTaxes = true } = options;
  verifierEntierPositif(ligne.prixUnitaireEnCents, "prixUnitaireEnCents");
  verifierEntierPositif(ligne.quantite, "quantite");
  if (!Number.isInteger(pourcentageRabais) || pourcentageRabais < 0 || pourcentageRabais > 100) {
    throw new RangeError(`pourcentageRabais doit être un entier entre 0 et 100 (reçu : ${pourcentageRabais})`);
  }

  const montantEnCents = ligne.prixUnitaireEnCents * ligne.quantite;
  const rabaisEnCents = arrondirFraction(montantEnCents * pourcentageRabais, 100);
  const montantApresRabais = montantEnCents - rabaisEnCents;

  const taxable = percevoirTaxes && ligne.statutTaxe === "TAXABLE";
  const tpsEnCents = taxable ? arrondirFraction(montantApresRabais * TAUX_TPS, CENT_MILLE) : 0;
  const tvqEnCents = taxable ? arrondirFraction(montantApresRabais * TAUX_TVQ, CENT_MILLE) : 0;

  return {
    montantEnCents,
    rabaisEnCents,
    tpsEnCents,
    tvqEnCents,
    totalEnCents: montantApresRabais + tpsEnCents + tvqEnCents,
  };
}

export function calculerTotaux(
  lignes: LigneACalculer[],
  options: OptionsCalcul = {},
): { lignes: LigneCalculee[]; totaux: Totaux } {
  const calculees = lignes.map((ligne) => calculerLigne(ligne, options));
  const somme = (cle: keyof LigneCalculee) => calculees.reduce((total, l) => total + l[cle], 0);

  return {
    lignes: calculees,
    totaux: {
      sousTotalEnCents: somme("montantEnCents"),
      rabaisEnCents: somme("rabaisEnCents"),
      tpsEnCents: somme("tpsEnCents"),
      tvqEnCents: somme("tvqEnCents"),
      totalEnCents: somme("totalEnCents"),
    },
  };
}

function verifierEntierPositif(valeur: number, nom: string) {
  if (!Number.isInteger(valeur) || valeur < 0) {
    throw new RangeError(`${nom} doit être un entier positif ou nul (reçu : ${valeur})`);
  }
}

// ─── Seuil de 30 000 $ (RM-17, US-17) ────────────────────────────────────────
// Simplification retenue pour le projet : ventes de l'année civile (1er janvier au 31 décembre),
// commandes payées et paiements d'abonnement (#111) compris. La vraie règle fiscale (trimestres civils,
// inscription aux fichiers de la TPS/TVQ) dépasse la portée du cours.

export const SEUIL_TAXES_PAR_DEFAUT_EN_CENTS = 3_000_000; // 30 000 $

// Seuil lu dans SEUIL_TAXES_CENTS (RM-17); 30 000 $ si la variable est absente.
export function lireSeuilTaxes(valeur: string | undefined = process.env.SEUIL_TAXES_CENTS): number {
  if (valeur === undefined || valeur.trim() === "") return SEUIL_TAXES_PAR_DEFAUT_EN_CENTS;
  const seuil = Number(valeur);
  if (!Number.isInteger(seuil) || seuil < 0) {
    throw new RangeError(`SEUIL_TAXES_CENTS doit être un entier positif en cents (reçu : « ${valeur} »)`);
  }
  return seuil;
}

// Les taxes sont perçues quand les ventes de l'année, commande en cours comprise, EXCÈDENT le seuil :
// 30 000,00 $ → pas de taxes; 30 000,01 $ → taxes sur toute la commande en cours.
// Les montants sont avant taxes et après rabais.
export function doitPercevoirTaxes(params: {
  ventesAnneeEnCents: number;
  commandeEnCents: number;
  seuilEnCents?: number;
}): boolean {
  const { ventesAnneeEnCents, commandeEnCents, seuilEnCents = lireSeuilTaxes() } = params;
  return ventesAnneeEnCents + commandeEnCents > seuilEnCents;
}

// L'année civile est celle du Québec. Le 1er janvier est toujours à l'heure normale de l'Est
// (UTC−5, pas d'heure avancée en hiver) : minuit à Lebel-sur-Quévillon = 5 h UTC.
const DECALAGE_HNE_EN_MS = 5 * 60 * 60 * 1000;

export function bornesAnneeCivile(annee: number): { debut: Date; fin: Date } {
  return {
    debut: new Date(Date.UTC(annee, 0, 1) + DECALAGE_HNE_EN_MS), // inclus
    fin: new Date(Date.UTC(annee + 1, 0, 1) + DECALAGE_HNE_EN_MS), // exclu
  };
}

// Année civile d'un moment donné, à l'heure du Québec (ex. 31 déc. 23 h 30 HNE → année en cours).
export function anneeCivile(moment: Date): number {
  return new Date(moment.getTime() - DECALAGE_HNE_EN_MS).getUTCFullYear();
}
