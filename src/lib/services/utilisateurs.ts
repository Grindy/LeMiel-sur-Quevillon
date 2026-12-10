import "server-only";

// Synchronisation des comptes Clerk avec la table Utilisateur (#39, US-24 critère 5).
// Appelée par le webhook de Clerk (user.created, user.updated) et, en secours, par
// utilisateurCourant() quand la fiche n'existe pas encore (ex. en local, sans tunnel public
// pour recevoir le webhook). Un même compte reçu deux fois ne crée qu'une seule fiche.

import { Prisma, type Utilisateur } from "@prisma/client";
import { donneesAnonymisees } from "@/lib/anonymisation";
import { prisma } from "@/lib/prisma";
import { supprimerClientStripe } from "@/lib/services/client-stripe";
import { libererReservation } from "@/lib/services/reservation";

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

// Anonymise le compte (US-28, ENF-05) : valeurs neutres, clerkId vidé, anonymiseLe rempli, adresses
// et panier supprimés. Les commandes sont conservées pour la comptabilité (rapport annuel, US-16);
// elles gardent leur copie de la livraison (Commande.livraison*) et leur adresseId devient null.
// Les commandes EN_ATTENTE sont annulées et leur stock est remis (RM-02) : la personne ne pourra plus
// payer, inutile d'attendre l'expiration de la session Stripe.
// Appelée par l'action « Supprimer mes données » et par le webhook user.deleted de Clerk : les deux
// peuvent arriver en même temps. Le marquage se fait en premier, sous condition (anonymiseLe null),
// donc un seul des deux fait le travail. Renvoie false si la fiche n'existe pas ou était déjà anonymisée.
export async function anonymiserUtilisateur(cle: { id: string } | { clerkId: string }): Promise<boolean> {
  const fiche = await prisma.utilisateur.findUnique({ where: cle, select: { id: true, stripeCustomerId: true } });
  if (!fiche) return false;
  const utilisateurId = fiche.id;

  const anonymise = await prisma.$transaction(async (tx) => {
    const { count } = await tx.utilisateur.updateMany({
      where: { id: utilisateurId, anonymiseLe: null },
      data: donneesAnonymisees(utilisateurId),
    });
    if (count === 0) return false;

    const enAttente = await tx.commande.findMany({
      where: { utilisateurId, statut: "EN_ATTENTE" },
      select: { id: true },
    });
    for (const { id } of enAttente) await libererReservation(tx, id);

    await tx.adresse.deleteMany({ where: { utilisateurId } });
    await tx.panier.deleteMany({ where: { utilisateurId } }); // ses lignes suivent (onDelete: Cascade)
    // Abonnement annulé chez Stripe (supprimerMesDonnees, #96; suppression du client Stripe pour le
    // webhook user.deleted de Clerk) : la ligne le reflète tout de suite, sans attendre #82
    await tx.abonnement.updateMany({
      where: { utilisateurId, statut: { not: "ANNULE" } },
      data: { statut: "ANNULE", annuleFinPeriode: false, graceJusquA: null },
    });
    return true;
  });
  // Après la transaction (appel réseau) : le client Stripe garde sinon le nom et le courriel réels
  // (ENF-05, Loi 25, revue #153). Un échec est journalisé; la fiche est déjà anonymisée.
  if (anonymise) await supprimerClientStripe(fiche.stripeCustomerId);
  return anonymise;
}
