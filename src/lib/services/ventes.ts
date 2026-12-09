import "server-only";

import { prisma } from "@/lib/prisma";
import { construireRapport, type Rapport } from "@/lib/rapport";
import {
  anneeCivile,
  bornesAnneeCivile,
  calculerTotaux,
  doitPercevoirTaxes,
  type LigneACalculer,
  type OptionsCalcul,
} from "@/lib/taxes";

// Ventes brutes payées d'une année civile, en cents : somme (sous-total − rabais) des commandes
// PAYEE, avant taxes (RM-17). Les commandes annulées, en attente ou remboursées ne comptent pas.
// Les paiements d'abonnement seront ajoutés par #111.
export async function ventesBrutesAnnee(annee: number): Promise<number> {
  const { debut, fin } = bornesAnneeCivile(annee);
  const { _sum } = await prisma.commande.aggregate({
    where: { statut: "PAYEE", payeeLe: { gte: debut, lt: fin } },
    _sum: { sousTotalEnCents: true, rabaisEnCents: true },
  });
  return (_sum.sousTotalEnCents ?? 0) - (_sum.rabaisEnCents ?? 0);
}

// Calcule les totaux d'un panier ou d'une commande en appliquant le seuil de 30 000 $ (RM-17) :
// le montant de la commande (après rabais, avant taxes) est ajouté aux ventes de l'année en cours.
// À utiliser côté serveur pour le panier (#56), la commande (#59) et l'abonnement (#78).
export async function calculerTotauxAvecSeuil(
  lignes: LigneACalculer[],
  options: Omit<OptionsCalcul, "percevoirTaxes"> = {},
  maintenant: Date = new Date(),
) {
  const { totaux } = calculerTotaux(lignes, { ...options, percevoirTaxes: false });
  const percevoirTaxes = doitPercevoirTaxes({
    ventesAnneeEnCents: await ventesBrutesAnnee(anneeCivile(maintenant)),
    commandeEnCents: totaux.sousTotalEnCents - totaux.rabaisEnCents,
  });
  return { ...calculerTotaux(lignes, { ...options, percevoirTaxes }), percevoirTaxes };
}

// Rapport annuel des ventes par produit (US-16, #86) : lignes des commandes PAYEE de l'année civile
// (1er janvier au 31 décembre, heure du Québec), même règle que ventesBrutesAnnee. Les commandes
// remboursées (REMBOURSEE, RM-04), annulées ou en attente ne comptent pas; celles d'un compte
// anonymisé comptent toujours (US-28). Regroupement et totaux : construireRapport (pur, testé).
export async function rapportVentesAnnee(annee: number): Promise<Rapport> {
  const { debut, fin } = bornesAnneeCivile(annee);
  const lignes = await prisma.ligneCommande.findMany({
    where: { commande: { statut: "PAYEE", payeeLe: { gte: debut, lt: fin } } },
    select: {
      produitId: true,
      nomProduit: true,
      formatProduit: true,
      quantite: true,
      prixUnitaireEnCents: true,
      rabaisEnCents: true,
      tpsEnCents: true,
      tvqEnCents: true,
    },
  });
  return construireRapport(lignes);
}
