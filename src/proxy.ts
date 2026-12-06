// Proxy Next.js 16 (anciennement « middleware ») : Clerk lit la session à chaque requête.
// Comme le recommande Clerk, l'accès n'est PAS vérifié ici selon l'adresse, mais dans chaque page
// et chaque action, côté serveur, avec obtenirSession() / exigerAdministrateur() (src/lib/session.ts) :
// /compte envoie un invité à /connexion; /admin exige le rôle ADMINISTRATEUR (RM-08, #42).
// /panier reste visible aux invités (maquette); le paiement y est réservé aux comptes connectés.

import { clerkMiddleware } from "@clerk/nextjs/server";

export default clerkMiddleware({ signInUrl: "/connexion", signUpUrl: "/inscription" });

export const config = {
  matcher: [
    // Toutes les routes sauf les fichiers internes de Next.js et les fichiers statiques
    "/((?!_next|[^?]*\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)",
    // Toujours pour les routes d'API (dont le webhook de Clerk)
    "/(api|trpc)(.*)",
  ],
};
