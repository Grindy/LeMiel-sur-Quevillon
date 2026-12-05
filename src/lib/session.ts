import "server-only";

// Session SIMULÉE en attendant l'authentification Clerk (#38).
// Clerk remplacera seulement ce fichier : les pages appellent obtenirSession() et ne savent
// pas d'où vient l'utilisateur.

import type { Utilisateur } from "@prisma/client";
import { connection } from "next/server";
import { abonnementsDemo, utilisateursDemo } from "./services/donnees-demo";

export type EtatDemo = "invite" | "client" | "abonne" | "admin";

// Changer cette valeur pour voir le site comme un invité, un nouveau client, un client abonné
// aux Amis du Rûcher ou un administrateur. La variable d'environnement LMSQ_ETAT_DEMO a priorité.
const ETAT_DEMO: EtatDemo = "client";

export type Session = {
  utilisateur: Utilisateur;
  estAbonne: boolean; // Ami du Rûcher valide (RM-05, RM-06)
  estAdmin: boolean; // rôle ADMINISTRATEUR (RM-08)
};

function etatDemo(): EtatDemo {
  const valeur = process.env.LMSQ_ETAT_DEMO;
  if (valeur === "invite" || valeur === "client" || valeur === "abonne" || valeur === "admin") {
    return valeur;
  }
  return ETAT_DEMO;
}

// Renvoie null si personne n'est connecté.
export async function obtenirSession(): Promise<Session | null> {
  // Lue à chaque requête (comme le sera une vraie session), pas figée au moment du build
  await connection();

  const etat = etatDemo();
  if (etat === "invite") return null;

  const utilisateur = utilisateursDemo[etat];
  // À remplacer par la vraie règle (#76 estAmiDuRucher : actif ou en période de grâce)
  const estAbonne = abonnementsDemo.some(
    (a) => a.utilisateurId === utilisateur.id && a.statut === "ACTIF",
  );

  return { utilisateur, estAbonne, estAdmin: utilisateur.role === "ADMINISTRATEUR" };
}
