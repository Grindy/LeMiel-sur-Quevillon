// Rapport annuel des ventes (US-16, #86, #87). Fonctions PURES, testées par Vitest : la lecture des
// lignes dans la BD est dans src/lib/services/ventes.ts (rapportVentesAnnee).
//
// Le rapport additionne directement les lignes des commandes payées, au cent près (RM-13) : les
// taxes sont celles réellement perçues à l'achat (0 $ sous le seuil de RM-17), pas recalculées.

import { z } from "zod";

export const PREMIERE_ANNEE_RAPPORT = 2026; // mise en ligne du site

// Validation de l'année choisie par l'administrateur (critères 3 et 4 de US-16)
export type ValidationAnnee = { ok: true; annee: number } | { ok: false; message: string };

// Année à 4 chiffres, validée avec Zod (#174) : pas de Number() direct sur la saisie
const schemaAnnee = z
  .string()
  .trim()
  .regex(/^\d{4}$/)
  .transform((texte) => Number.parseInt(texte, 10));

export function validerAnneeRapport(valeur: string | undefined, anneeCourante: number): ValidationAnnee {
  const lecture = schemaAnnee.safeParse(valeur ?? "");
  if (!lecture.success) {
    return { ok: false, message: "Saisissez une année valide (ex. 2026)." };
  }
  const annee = lecture.data;
  if (annee > anneeCourante) {
    return { ok: false, message: "Saisissez une année présente ou passée valide." };
  }
  if (annee < PREMIERE_ANNEE_RAPPORT) {
    return { ok: false, message: `Choisissez une année à partir de ${PREMIERE_ANNEE_RAPPORT}` };
  }
  return { ok: true, annee };
}

// Ligne de commande payée, telle que copiée au moment de l'achat (RM-07)
export type LigneVendue = {
  produitId: string;
  nomProduit: string;
  formatProduit: string;
  quantite: number;
  prixUnitaireEnCents: number;
  rabaisEnCents: number;
  tpsEnCents: number;
  tvqEnCents: number;
};

export type LigneRapport = {
  cle: string;
  nomProduit: string;
  formatProduit: string;
  quantite: number;
  prixUnitaireEnCents: number;
  brutEnCents: number; // quantité × prix unitaire
  rabaisEnCents: number;
  tpsEnCents: number;
  tvqEnCents: number;
};

export type TotauxRapport = Omit<LigneRapport, "cle" | "nomProduit" | "formatProduit" | "prixUnitaireEnCents">;

export type Rapport = { lignes: LigneRapport[]; totaux: TotauxRapport };

// Une ligne par produit, par libellé et par prix unitaire : si le prix d'un produit a changé pendant
// l'année, chaque prix a sa ligne, pour que « quantité × prix unitaire = total brut » reste vrai.
// Le nom et le format font aussi partie de la clé (copies prises à l'achat, RM-07) : un produit
// renommé pendant l'année a une ligne par nom, au lieu d'un libellé qui dépendrait de l'ordre de
// lecture des lignes. Lignes triées par nom, format, puis prix.
export function construireRapport(vendues: LigneVendue[]): Rapport {
  const parCle = new Map<string, LigneRapport>();
  for (const v of vendues) {
    const cle = JSON.stringify([v.produitId, v.nomProduit, v.formatProduit, v.prixUnitaireEnCents]);
    const ligne = parCle.get(cle) ?? {
      cle,
      nomProduit: v.nomProduit,
      formatProduit: v.formatProduit,
      quantite: 0,
      prixUnitaireEnCents: v.prixUnitaireEnCents,
      brutEnCents: 0,
      rabaisEnCents: 0,
      tpsEnCents: 0,
      tvqEnCents: 0,
    };
    ligne.quantite += v.quantite;
    ligne.brutEnCents += v.quantite * v.prixUnitaireEnCents;
    ligne.rabaisEnCents += v.rabaisEnCents;
    ligne.tpsEnCents += v.tpsEnCents;
    ligne.tvqEnCents += v.tvqEnCents;
    parCle.set(cle, ligne);
  }

  const lignes = [...parCle.values()].sort(
    (a, b) =>
      a.nomProduit.localeCompare(b.nomProduit, "fr") ||
      a.formatProduit.localeCompare(b.formatProduit, "fr") ||
      a.prixUnitaireEnCents - b.prixUnitaireEnCents,
  );

  const totaux: TotauxRapport = { quantite: 0, brutEnCents: 0, rabaisEnCents: 0, tpsEnCents: 0, tvqEnCents: 0 };
  for (const l of lignes) {
    totaux.quantite += l.quantite;
    totaux.brutEnCents += l.brutEnCents;
    totaux.rabaisEnCents += l.rabaisEnCents;
    totaux.tpsEnCents += l.tpsEnCents;
    totaux.tvqEnCents += l.tvqEnCents;
  }
  return { lignes, totaux };
}

// ─── Abonnements et seuil de taxes (RM-17, #111) ─────────────────────────────

// Paiements d'abonnement « Amis du Rûcher » de l'année (table PaiementAbonnement), avant taxes
export type AbonnementsAnnee = { nombrePaiements: number; montantEnCents: number };

// Ventes de l'année comparées au seuil de taxes. Les taxes s'appliquent à la commande qui fait
// dépasser le seuil et à toutes les suivantes (doitPercevoirTaxes) : une fois le seuil dépassé, il
// ne reste rien (resteEnCents = 0).
export type EtatSeuil = { ventesEnCents: number; seuilEnCents: number; depasse: boolean; resteEnCents: number };

export function etatSeuil(ventesEnCents: number, seuilEnCents: number): EtatSeuil {
  const depasse = ventesEnCents > seuilEnCents;
  return { ventesEnCents, seuilEnCents, depasse, resteEnCents: depasse ? 0 : seuilEnCents - ventesEnCents };
}
