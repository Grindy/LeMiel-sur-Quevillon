import "server-only";

import type { Produit } from "@prisma/client";
import { lignesPanierDemo, produitsDemo } from "./donnees-demo";

export type LignePanier = { produit: Produit; quantite: number };

export type Recapitulatif = {
  sousTotalEnCents: number;
  tpsEnCents: number;
  tvqEnCents: number;
  totalEnCents: number;
};

// Panier de l'utilisateur (null = invité).
// À brancher sur Prisma (branche CRUD, #53). À décider : panier d'un invité (cookie) ou
// connexion obligatoire avant d'ajouter au panier.
export async function obtenirPanier(utilisateurId: string | null): Promise<LignePanier[]> {
  void utilisateurId;
  return lignesPanierDemo.flatMap(({ produitId, quantite }) => {
    const produit = produitsDemo.find((p) => p.id === produitId);
    return produit ? [{ produit, quantite }] : [];
  });
}

// CALCUL TEMPORAIRE pour l'affichage : TPS 5 % et TVQ 9,975 % par ligne sur les produits
// taxables, arrondies taxe par taxe. À remplacer par la fonction testée de #36 (RM-13, RM-16)
// et le seuil de 30 000 $ de #89 (RM-17), calculés côté serveur (RM-12).
export function calculerRecapitulatif(lignes: LignePanier[]): Recapitulatif {
  let sousTotalEnCents = 0;
  let tpsEnCents = 0;
  let tvqEnCents = 0;

  for (const { produit, quantite } of lignes) {
    const montant = produit.prixEnCents * quantite;
    sousTotalEnCents += montant;
    if (produit.statutTaxe === "TAXABLE") {
      tpsEnCents += Math.round(montant * 0.05);
      tvqEnCents += Math.round(montant * 0.09975);
    }
  }

  return {
    sousTotalEnCents,
    tpsEnCents,
    tvqEnCents,
    totalEnCents: sousTotalEnCents + tpsEnCents + tvqEnCents,
  };
}
