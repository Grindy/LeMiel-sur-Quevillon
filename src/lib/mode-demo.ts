// Mode démo (développement seulement) : LMSQ_ETAT_DEMO=invite|client|abonne|admin fait voir le site
// comme un utilisateur de démonstration (src/lib/services/donnees-demo.ts) au lieu de la session
// Clerk. Utile pour voir les états remplis et l'administration tant que les branches CRUD ne lisent
// pas la base. La variable est ignorée en production (npm run build / start, Vercel).
//
// Pas de « server-only » : ne contient aucun secret, seulement la lecture de LMSQ_ETAT_DEMO.

export type EtatDemo = "invite" | "client" | "abonne" | "admin";

const ETATS: readonly string[] = ["invite", "client", "abonne", "admin"];

// Renvoie null si le mode démo est inactif : la session vient alors de Clerk.
export function etatDemo(): EtatDemo | null {
  if (process.env.NODE_ENV === "production") return null;
  const valeur = process.env.LMSQ_ETAT_DEMO;
  return valeur && ETATS.includes(valeur) ? (valeur as EtatDemo) : null;
}
