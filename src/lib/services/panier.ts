import "server-only";

import type { Produit } from "@prisma/client";
import type { OptionsCalcul } from "@/lib/taxes";
import { stockDisponiblePourClient } from "@/lib/panier";
import { prisma } from "@/lib/prisma";
import { quantitesReservees } from "./reservation";
import { calculerTotauxAvecSeuil } from "./ventes";

// reserve : exemplaires de ce produit déjà réservés par une commande EN_ATTENTE du client (#59);
// stockDisponible : ce qu'il peut avoir dans son panier (stock publié + reserve)
export type LignePanier = { produit: Produit; quantite: number; reserve: number; stockDisponible: number };

export type Recapitulatif = {
  sousTotalEnCents: number;
  tpsEnCents: number;
  tvqEnCents: number;
  totalEnCents: number;
  percevoirTaxes: boolean; // faux sous le seuil de 30 000 $ (RM-17) : TPS et TVQ à 0,00 $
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
  const reservees = await quantitesReservees(prisma, utilisateurId);
  return lignes.map(({ produit, quantite }) => {
    const reserve = reservees.get(produit.id) ?? 0;
    return { produit, quantite, reserve, stockDisponible: stockDisponiblePourClient(produit, reserve) };
  });
}

// Par produit : quantité dans le panier du client et exemplaires qu'il a réservés (#140). Comprend
// les produits réservés par une commande EN_ATTENTE mais retirés du panier depuis : ces exemplaires
// restent à lui (stockDisponiblePourClient), comme dans ajouterAuPanier. Invité : aucune entrée.
export type QuantitesClient = Map<string, { dansLePanier: number; reserve: number }>;

export async function obtenirQuantitesClient(utilisateurId: string | null): Promise<QuantitesClient> {
  const quantites: QuantitesClient = new Map();
  if (!utilisateurId) return quantites;
  const [lignes, reservees] = await Promise.all([
    prisma.produitPanier.findMany({
      where: { panier: { utilisateurId } },
      select: { produitId: true, quantite: true },
    }),
    quantitesReservees(prisma, utilisateurId),
  ]);
  for (const [produitId, reserve] of reservees) quantites.set(produitId, { dansLePanier: 0, reserve });
  for (const { produitId, quantite } of lignes) {
    quantites.set(produitId, { dansLePanier: quantite, reserve: reservees.get(produitId) ?? 0 });
  }
  return quantites;
}

// Récapitulatif du panier (#56, US-03), calculé côté serveur à partir des prix de la BD (RM-12) :
// taxes par ligne de src/lib/taxes.ts (RM-13, RM-16) et seuil de 30 000 $ de ventes de l'année
// (RM-17, calculerTotauxAvecSeuil). La création de la commande (#59) fait le même calcul : le total
// affiché ici est celui qui sera payé. Code promo du panier (pourcentageRabais) : #100, #101.
export async function calculerRecapitulatif(
  lignes: LignePanier[],
  options: Omit<OptionsCalcul, "percevoirTaxes"> = {},
): Promise<Recapitulatif> {
  // Panier vide (ou invité) : rien à calculer, et la page ne dépend pas de la BD (revue #133)
  if (lignes.length === 0) {
    return { sousTotalEnCents: 0, tpsEnCents: 0, tvqEnCents: 0, totalEnCents: 0, percevoirTaxes: false };
  }

  const { totaux, percevoirTaxes } = await calculerTotauxAvecSeuil(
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
    percevoirTaxes,
  };
}
