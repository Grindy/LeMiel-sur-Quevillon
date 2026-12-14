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
import { env } from "@/lib/env";

// Version d'API fixée par le SDK installé (stripe 23.2.0). La garder identique à celle de
// l'endpoint du webhook dans le tableau de bord de Stripe, sinon le contenu des événements diffère.
export const VERSION_API_STRIPE = "2026-11-18.endive";

let client: Stripe | null = null;

// Clé de test validée par src/lib/env.ts : une clé réelle (sk_live_) est toujours refusée (#171).
// Exportée pour les scripts qui la passent à la Stripe CLI.
export function verifierCleStripe(): string {
  return env("STRIPE_SECRET_KEY");
}

export function stripe(): Stripe {
  client ??= new Stripe(verifierCleStripe(), {
    apiVersion: VERSION_API_STRIPE,
    appInfo: { name: "LeMiel-sur-Quevillon" },
  });
  return client;
}
