import "server-only";

import type { Produit } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { filtreCatalogue } from "@/lib/catalogue";
import { produitsDemo, ventesDemo } from "./donnees-demo";

export type ProduitAdmin = Produit & { ventes: number };

// Produits visibles dans le catalogue (RM-11, voir filtreCatalogue) : EN_STOCK, plus EPUISE depuis
// 30 jours ou moins; jamais les BROUILLON. Ordre de création (celui du seed et de la maquette).
export async function listerProduitsCatalogue(): Promise<Produit[]> {
  return prisma.produit.findMany({
    where: filtreCatalogue(),
    orderBy: { creeLe: "asc" },
  });
}

// Tous les produits, avec les ventes de l'année, triés par quantité disponible (maquette admin).
// À brancher sur Prisma (branche CRUD, #46 et #86).
export async function listerProduitsAdmin(): Promise<ProduitAdmin[]> {
  return produitsDemo
    .map((p) => ({ ...p, ventes: ventesDemo[p.id] ?? 0 }))
    .sort((a, b) => b.quantiteDisponible - a.quantiteDisponible);
}
