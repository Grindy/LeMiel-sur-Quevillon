import "server-only";

// Utilisateur courant à partir de la session Clerk (#40). À utiliser dans les Server Components,
// les server actions et les route handlers; jamais dans un composant « use client ».

import type { Utilisateur } from "@prisma/client";
import { auth, currentUser } from "@clerk/nextjs/server";
import { prisma } from "@/lib/prisma";
import { courrielPrincipal, synchroniserUtilisateur } from "@/lib/services/utilisateurs";

// Fiche Utilisateur de la personne connectée, ou null si personne n'est connecté.
// Si le webhook n'a pas encore créé la fiche, elle est créée ici à partir du compte Clerk.
export async function utilisateurCourant(): Promise<Utilisateur | null> {
  const { userId } = await auth();
  if (!userId) return null;

  const utilisateur = await prisma.utilisateur.findUnique({ where: { clerkId: userId } });
  if (utilisateur) return utilisateur;

  const compte = await currentUser();
  if (!compte) return null;
  const courriel = courrielPrincipal(compte.emailAddresses, compte.primaryEmailAddressId);
  if (!courriel) return null; // Clerk exige un courriel à l'inscription; ne devrait pas arriver

  return synchroniserUtilisateur({
    clerkId: userId,
    courriel,
    prenom: compte.firstName ?? "",
    nom: compte.lastName ?? "",
  });
}
