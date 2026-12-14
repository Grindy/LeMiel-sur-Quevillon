import "server-only";

import type { Commande, StatutCommande } from "@prisma/client";
import { COMMANDES_PAR_PAGE, pagination, type FiltresCommandesAdmin } from "@/lib/commandes-admin";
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

// Commande d'une session Stripe Checkout, pour la confirmation au retour de Stripe (US-02, #65).
// Filtrée sur l'utilisateur connecté (RM-08) : le session_id de l'adresse ne suffit pas pour voir la
// commande d'un autre client. Le statut peut encore être EN_ATTENTE si le webhook (#63) n'est pas
// encore arrivé : c'est lui seul qui marque la commande payée (RM-15).
export async function obtenirCommandeDeSession(utilisateurId: string, sessionId: string) {
  return prisma.commande.findFirst({
    where: { stripeCheckoutSessionId: sessionId, utilisateurId },
    select: {
      numero: true,
      statut: true,
      totalEnCents: true,
      lignes: { select: { id: true, nomProduit: true, formatProduit: true, quantite: true }, orderBy: { nomProduit: "asc" } },
    },
  });
}

// Commandes de TOUS les clients pour /admin/commandes (#179, A7). Aucun contrôle d'accès ici : la page
// appelle exigerAdministrateur() avant (RM-08). Une page de COMMANDES_PAR_PAGE commandes à la fois, de
// la plus récente à la plus ancienne, et le nombre de commandes de chaque statut pour les filtres.
// Seuls les champs affichés sont lus (pas de jointure complète sur l'utilisateur).
export async function listerCommandesAdmin(filtres: FiltresCommandesAdmin) {
  const where = filtres.statut ? { statut: filtres.statut } : {};

  const [total, parStatut] = await Promise.all([
    prisma.commande.count({ where }),
    prisma.commande.groupBy({ by: ["statut"], _count: { _all: true } }),
  ]);
  const { pageCourante, nombrePages, sauter } = pagination(total, filtres.page);

  const commandes = await prisma.commande.findMany({
    where,
    // numero en second : ordre stable entre deux pages si deux commandes ont la même date
    orderBy: [{ creeLe: "desc" }, { numero: "desc" }],
    skip: sauter,
    take: COMMANDES_PAR_PAGE,
    select: {
      id: true,
      numero: true,
      statut: true,
      creeLe: true,
      payeeLe: true,
      expireLe: true,
      totalEnCents: true,
      livraisonNom: true,
      utilisateur: { select: { courriel: true, anonymiseLe: true } },
      lignes: { select: { quantite: true } },
    },
  });

  const compteParStatut: Partial<Record<StatutCommande, number>> = {};
  for (const groupe of parStatut) compteParStatut[groupe.statut] = groupe._count._all;

  return {
    commandes: commandes.map(({ lignes, ...commande }) => ({
      ...commande,
      nombreProduits: lignes.reduce((somme, ligne) => somme + ligne.quantite, 0),
    })),
    total,
    pageCourante,
    nombrePages,
    compteParStatut,
  };
}

export type ListeCommandesAdmin = Awaited<ReturnType<typeof listerCommandesAdmin>>;
