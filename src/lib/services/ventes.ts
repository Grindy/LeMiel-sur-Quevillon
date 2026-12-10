import "server-only";

import { prisma } from "@/lib/prisma";
import { construireRapport, type AbonnementsAnnee, type Rapport } from "@/lib/rapport";
import {
  anneeCivile,
  bornesAnneeCivile,
  calculerTotaux,
  doitPercevoirTaxes,
  type LigneACalculer,
  type OptionsCalcul,
} from "@/lib/taxes";

// Ventes brutes payées d'une année civile, en cents (RM-17), avant taxes et après rabais :
// - commandes PAYEE : sous-total − rabais (les commandes annulées, en attente ou remboursées ne
//   comptent pas);
// - paiements d'abonnement « Amis du Rûcher » (#111), enregistrés par le webhook invoice.paid.
export async function ventesBrutesAnnee(annee: number): Promise<number> {
  const { debut, fin } = bornesAnneeCivile(annee);
  const [commandes, abonnements] = await Promise.all([
    prisma.commande.aggregate({
      where: { statut: "PAYEE", payeeLe: { gte: debut, lt: fin } },
      _sum: { sousTotalEnCents: true, rabaisEnCents: true },
    }),
    prisma.paiementAbonnement.aggregate({
      where: { payeLe: { gte: debut, lt: fin } },
      _sum: { montantEnCents: true },
    }),
  ]);
  return (
    (commandes._sum.sousTotalEnCents ?? 0) - (commandes._sum.rabaisEnCents ?? 0) + (abonnements._sum.montantEnCents ?? 0)
  );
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

// Paiements d'abonnement « Amis du Rûcher » de l'année civile (#111), pour le rapport de /admin :
// nombre de paiements et montant avant taxes (même source que ventesBrutesAnnee).
export async function abonnementsAnnee(annee: number): Promise<AbonnementsAnnee> {
  const { debut, fin } = bornesAnneeCivile(annee);
  const { _count, _sum } = await prisma.paiementAbonnement.aggregate({
    where: { payeLe: { gte: debut, lt: fin } },
    _count: true,
    _sum: { montantEnCents: true },
  });
  return { nombrePaiements: _count, montantEnCents: _sum.montantEnCents ?? 0 };
}
