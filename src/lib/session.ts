import "server-only";

// Session de l'utilisateur : vient de Clerk (#38, #40). Les pages appellent obtenirSession() et
// ne savent pas d'où vient l'utilisateur.
// En développement, LMSQ_ETAT_DEMO (invite, client, abonne, admin) remplace la session Clerk par un
// utilisateur de démonstration (voir src/lib/mode-demo.ts).

import type { Utilisateur } from "@prisma/client";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { estAmiDuRucher } from "./abonnement";
import { abonnementAGerer } from "./portail";
import { etatDemo } from "./mode-demo";
import { prisma } from "./prisma";
import { abonnementsDemo, utilisateursDemo } from "./services/donnees-demo";
import { utilisateurCourant } from "./utilisateur";

export type Session = {
  utilisateur: Utilisateur;
  estAbonne: boolean; // Ami du Rûcher valide (RM-05, RM-06)
  // Abonnement encore ouvert chez Stripe, même en retard après la grâce ou impayé : « Gérer mon
  // abonnement » reste offert pour changer la carte (revue #159)
  abonnementAGerer: boolean;
  estAdmin: boolean; // rôle ADMINISTRATEUR (RM-08)
};

// Renvoie null si personne n'est connecté.
export async function obtenirSession(): Promise<Session | null> {
  // Lue à chaque requête, pas figée au moment du build
  await connection();

  const demo = etatDemo();
  if (demo !== null) return sessionDemo(demo);

  const utilisateur = await utilisateurCourant();
  if (!utilisateur) return null;

  const abonnement = await prisma.abonnement.findUnique({ where: { utilisateurId: utilisateur.id } });
  // Ami du Rûcher valide : actif ou en période de grâce (RM-05, RM-06)
  const estAbonne = estAmiDuRucher(abonnement);

  return {
    utilisateur,
    estAbonne,
    abonnementAGerer: abonnementAGerer(abonnement),
    estAdmin: utilisateur.role === "ADMINISTRATEUR",
  };
}

// Pour les pages et les actions réservées aux administrateurs (RM-08) : envoie un invité à la
// connexion et un client à l'accueil. Renvoie la session de l'administrateur.
export async function exigerAdministrateur(): Promise<Session> {
  const session = await obtenirSession();
  if (!session) redirect("/connexion");
  if (!session.estAdmin) redirect("/");
  return session;
}

function sessionDemo(etat: NonNullable<ReturnType<typeof etatDemo>>): Session | null {
  if (etat === "invite") return null;

  const utilisateur = utilisateursDemo[etat];
  // Ami du Rûcher valide : actif ou en période de grâce (RM-05, RM-06)
  const abonnement = abonnementsDemo.find((a) => a.utilisateurId === utilisateur.id);
  const estAbonne = estAmiDuRucher(abonnement);

  return {
    utilisateur,
    estAbonne,
    abonnementAGerer: abonnementAGerer(abonnement),
    estAdmin: utilisateur.role === "ADMINISTRATEUR",
  };
}
