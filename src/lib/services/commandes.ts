import "server-only";

import type { Commande } from "@prisma/client";
import { commandesDemo } from "./donnees-demo";

// Toutes les commandes de l'utilisateur, de la plus récente à la plus ancienne (US-27).
// À brancher sur Prisma (branche CRUD, #93).
export async function listerCommandes(utilisateurId: string): Promise<Commande[]> {
  return commandesDemo
    .filter((c) => c.utilisateurId === utilisateurId)
    .sort((a, b) => b.creeLe.getTime() - a.creeLe.getTime());
}
