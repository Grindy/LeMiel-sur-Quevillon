import "server-only";

import type { Produit } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { filtreCatalogue } from "@/lib/catalogue";
import { anneeCivile, bornesAnneeCivile } from "@/lib/taxes";

export type ProduitAdmin = Produit & { ventes: number };

// Produits visibles dans le catalogue (RM-11, voir filtreCatalogue) : EN_STOCK, plus EPUISE depuis
// 30 jours ou moins; jamais les BROUILLON. Ordre de création (celui du seed et de la maquette).
export async function listerProduitsCatalogue(): Promise<Produit[]> {
  return prisma.produit.findMany({
    where: filtreCatalogue(),
    orderBy: { creeLe: "asc" },
  });
}

// Tous les produits (brouillons compris), avec les ventes de l'année, triés par quantité disponible
// (maquette admin, #46).
export async function listerProduitsAdmin(maintenant: Date = new Date()): Promise<ProduitAdmin[]> {
  const [produits, ventes] = await Promise.all([
    prisma.produit.findMany({ orderBy: [{ quantiteDisponible: "desc" }, { nom: "asc" }] }),
    quantitesVenduesAnnee(anneeCivile(maintenant)),
  ]);
  return produits.map((p) => ({ ...p, ventes: ventes.get(p.id) ?? 0 }));
}

// Exemplaires vendus par produit pendant l'année civile : lignes des commandes PAYEE seulement
// (même règle que ventesBrutesAnnee). Le rapport détaillé des ventes reste à faire (#86).
async function quantitesVenduesAnnee(annee: number): Promise<Map<string, number>> {
  const { debut, fin } = bornesAnneeCivile(annee);
  const groupes = await prisma.ligneCommande.groupBy({
    by: ["produitId"],
    where: { commande: { statut: "PAYEE", payeeLe: { gte: debut, lt: fin } } },
    _sum: { quantite: true },
  });
  return new Map(groupes.map((g) => [g.produitId, g._sum.quantite ?? 0]));
}
