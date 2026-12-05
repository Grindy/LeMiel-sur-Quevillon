import "server-only";

import type { Adresse } from "@prisma/client";
import { adressesDemo } from "./donnees-demo";

// Adresses de livraison de l'utilisateur, celle par défaut en premier.
// À brancher sur Prisma (branche CRUD, #51).
export async function listerAdresses(utilisateurId: string): Promise<Adresse[]> {
  return adressesDemo
    .filter((a) => a.utilisateurId === utilisateurId)
    .sort((a, b) => Number(b.parDefaut) - Number(a.parDefaut));
}
