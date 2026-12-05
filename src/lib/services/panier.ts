import "server-only";

import type { Produit } from "@prisma/client";
import { calculerTotaux, type OptionsCalcul } from "@/lib/taxes";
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

// Récapitulatif du panier calculé par la fonction de src/lib/taxes.ts (RM-13, RM-16), côté serveur (RM-12).
// Tant que le panier lit les données de démo, les taxes sont toujours affichées. Avec la BD (#56),
// utiliser calculerTotauxAvecSeuil() de ./ventes pour appliquer le seuil de 30 000 $ (RM-17)
// et le code promo du panier (#100, #101).
export function calculerRecapitulatif(lignes: LignePanier[], options: OptionsCalcul = {}): Recapitulatif {
  const { totaux } = calculerTotaux(
    lignes.map(({ produit, quantite }) => ({
      prixUnitaireEnCents: produit.prixEnCents,
      quantite,
      statutTaxe: produit.statutTaxe,
    })),
    options,
  );

  return {
    sousTotalEnCents: totaux.sousTotalEnCents,
    tpsEnCents: totaux.tpsEnCents,
    tvqEnCents: totaux.tvqEnCents,
    totalEnCents: totaux.totalEnCents,
  };
}
