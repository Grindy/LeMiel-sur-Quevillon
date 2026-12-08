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

// Détail d'une commande (US-27, #94) : lignes et adresse telles que copiées à l'achat (RM-07).
// Filtrée sur le numéro ET l'utilisateur connecté (RM-08) : la commande d'un autre client donne null,
// exactement comme un numéro inexistant (on ne révèle pas qu'elle existe).
export async function obtenirCommande(utilisateurId: string, numero: number) {
  return prisma.commande.findFirst({
    where: { numero, utilisateurId },
    include: {
      lignes: { orderBy: { nomProduit: "asc" } },
      codePromo: { select: { code: true } },
    },
  });
}
