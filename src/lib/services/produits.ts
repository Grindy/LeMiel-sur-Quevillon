import "server-only";

import type { Produit } from "@prisma/client";
import { produitsDemo, ventesDemo } from "./donnees-demo";

export type ProduitAdmin = Produit & { ventes: number };

// Produits visibles dans le catalogue (RM-11) : EN_STOCK, plus EPUISE depuis 30 jours ou moins;
// jamais les BROUILLON.
// À brancher sur Prisma (branche CRUD, #33).
export async function listerProduitsCatalogue(): Promise<Produit[]> {
  const limite = Date.now() - 30 * 24 * 60 * 60 * 1000;
  return produitsDemo.filter(
    (p) =>
      p.statut === "EN_STOCK" ||
      (p.statut === "EPUISE" && p.epuiseLe !== null && p.epuiseLe.getTime() >= limite),
  );
}

// Tous les produits, avec les ventes de l'année, triés par quantité disponible (maquette admin).
// À brancher sur Prisma (branche CRUD, #46 et #86).
export async function listerProduitsAdmin(): Promise<ProduitAdmin[]> {
  return produitsDemo
    .map((p) => ({ ...p, ventes: ventesDemo[p.id] ?? 0 }))
    .sort((a, b) => b.quantiteDisponible - a.quantiteDisponible);
}
