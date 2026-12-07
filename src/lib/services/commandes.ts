import "server-only";

import type { Commande } from "@prisma/client";
import { prisma } from "@/lib/prisma";

// Commande de l'historique avec le nombre de produits achetés (somme des quantités des lignes)
export type CommandeResume = Commande & { nombreProduits: number };

// Toutes les commandes de l'utilisateur, de la plus récente à la plus ancienne, quel que soit leur
// statut (US-27, #93). Seules ses propres commandes sont lues (RM-08).
export async function listerCommandes(utilisateurId: string): Promise<CommandeResume[]> {
  const commandes = await prisma.commande.findMany({
    where: { utilisateurId },
    orderBy: { creeLe: "desc" },
    include: { lignes: { select: { quantite: true } } },
  });

  return commandes.map(({ lignes, ...commande }) => ({
    ...commande,
    nombreProduits: lignes.reduce((total, ligne) => total + ligne.quantite, 0),
  }));
}
