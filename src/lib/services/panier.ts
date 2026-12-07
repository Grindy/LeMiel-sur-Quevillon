import "server-only";

import type { Produit } from "@prisma/client";
import { calculerTotaux, type OptionsCalcul } from "@/lib/taxes";
import { prisma } from "@/lib/prisma";

export type LignePanier = { produit: Produit; quantite: number };

export type Recapitulatif = {
  sousTotalEnCents: number;
  tpsEnCents: number;
  tvqEnCents: number;
  totalEnCents: number;
};

// Lignes du panier de l'utilisateur, dans l'ordre d'ajout, avec le produit relu dans la BD
// (prix et stock à jour, RM-12). Invité (null) : panier vide en attendant le panier d'invité (#120).
export async function obtenirPanier(utilisateurId: string | null): Promise<LignePanier[]> {
  if (!utilisateurId) return [];
  const lignes = await prisma.produitPanier.findMany({
    where: { panier: { utilisateurId } },
    include: { produit: true },
    orderBy: { ajouteLe: "asc" },
  });
  return lignes.map(({ produit, quantite }) => ({ produit, quantite }));
}

// Récapitulatif du panier calculé par la fonction de src/lib/taxes.ts (RM-13, RM-16), côté serveur (RM-12).
// Pour l'instant, les taxes sont toujours affichées. Pour la page du panier (#56),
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
