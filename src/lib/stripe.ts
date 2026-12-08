import "server-only";

// Client Stripe du serveur (#58). Ne l'importer que depuis des server actions, des route handlers
// (webhook, #62) ou des scripts lancés avec « --conditions=react-server » : la clé secrète ne doit
// jamais arriver dans le navigateur.
//
// Clé : STRIPE_SECRET_KEY (Stripe → Developers → API keys, mode test : « sk_test_… »).
// Le client est créé au premier appel, pas à l'import : sans clé, le build et les pages qui
// n'utilisent pas Stripe fonctionnent quand même; seule l'action de paiement échoue, avec un
// message clair dans la console du serveur.

import Stripe from "stripe";

// Version d'API fixée par le SDK installé (stripe 23.2.0). La garder identique à celle de
// l'endpoint du webhook dans le tableau de bord de Stripe, sinon le contenu des événements diffère.
export const VERSION_API_STRIPE = "2026-11-18.endive";

let client: Stripe | null = null;

// Vérifie la clé : présente, et une clé de test hors production (jamais de vrais paiements en
// développement). Exportée pour le script d'essai.
export function verifierCleStripe(
  cle: string | undefined = process.env.STRIPE_SECRET_KEY,
  production: boolean = process.env.NODE_ENV === "production" && process.env.VERCEL_ENV === "production",
): string {
  if (!cle) throw new Error("STRIPE_SECRET_KEY est absente : ajoutez la clé secrète de test de Stripe dans .env.");
  if (!cle.startsWith("sk_test_") && !cle.startsWith("rk_test_") && !production) {
    throw new Error("STRIPE_SECRET_KEY doit être une clé de TEST (sk_test_…) hors production.");
  }
  return cle;
}

export function stripe(): Stripe {
  client ??= new Stripe(verifierCleStripe(), {
    apiVersion: VERSION_API_STRIPE,
    appInfo: { name: "LeMiel-sur-Quevillon" },
  });
  return client;
}
