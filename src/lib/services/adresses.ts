import "server-only";

import type { Adresse } from "@prisma/client";
import { prisma } from "@/lib/prisma";

// Adresses de livraison de l'utilisateur : celle par défaut en premier (présélectionnée dans le
// panier, #57), puis les plus récentes.
export async function listerAdresses(utilisateurId: string): Promise<Adresse[]> {
  return prisma.adresse.findMany({
    where: { utilisateurId },
    orderBy: [{ parDefaut: "desc" }, { creeLe: "desc" }],
  });
}
