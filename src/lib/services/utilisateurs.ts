import "server-only";

// Synchronisation des comptes Clerk avec la table Utilisateur (#39, US-24 critère 5).
// Appelée par le webhook de Clerk (user.created, user.updated) et, en secours, par
// utilisateurCourant() quand la fiche n'existe pas encore (ex. en local, sans tunnel public
// pour recevoir le webhook). Un même compte reçu deux fois ne crée qu'une seule fiche.

import { Prisma, type Utilisateur } from "@prisma/client";
import { prisma } from "@/lib/prisma";

export type DonneesClerk = {
  clerkId: string;
  courriel: string;
  prenom: string;
  nom: string;
};

// Forme commune à l'utilisateur de currentUser() (camelCase) et à celui du webhook (snake_case)
type CourrielClerk = { id: string; emailAddress?: string; email_address?: string };

// Le courriel principal du compte Clerk, sinon le premier.
export function courrielPrincipal(courriels: CourrielClerk[], idPrincipal: string | null): string | null {
  const choisi = courriels.find((c) => c.id === idPrincipal) ?? courriels[0];
  return choisi?.emailAddress ?? choisi?.email_address ?? null;
}

export async function synchroniserUtilisateur(donnees: DonneesClerk): Promise<Utilisateur> {
  const { clerkId, courriel, prenom, nom } = donnees;

  // Fiche déjà créée sans compte Clerk avec ce courriel (ex. seed) : on la lie au compte
  const sansCompte = await prisma.utilisateur.findFirst({ where: { courriel, clerkId: null } });
  if (sansCompte) {
    return prisma.utilisateur.update({ where: { id: sansCompte.id }, data: { clerkId, prenom, nom } });
  }

  try {
    // upsert sur clerkId (unique) : un événement reçu deux fois ne crée pas de doublon
    return await prisma.utilisateur.upsert({
      where: { clerkId },
      create: { clerkId, courriel, prenom, nom },
      update: { courriel, prenom, nom },
    });
  } catch (erreur) {
    // Création simultanée par le webhook et par utilisateurCourant() : l'autre a gagné
    if (erreur instanceof Prisma.PrismaClientKnownRequestError && erreur.code === "P2002") {
      const existant = await prisma.utilisateur.findUnique({ where: { clerkId } });
      if (existant) return existant;
    }
    throw erreur;
  }
}
