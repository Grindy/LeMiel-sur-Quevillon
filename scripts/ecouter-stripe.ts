// Relaie les webhooks de test de Stripe vers le serveur local (#58, #62).
// Usage : npm run stripe:ecouter   (avec « npm run dev » lancé dans un autre terminal)
//
// La Stripe CLI reçoit la clé de .env (--api-key) : les événements relayés viennent du MÊME compte
// que celui utilisé par le code, quel que soit le compte connecté avec « stripe login ».
// Copier le secret « whsec_… » affiché dans STRIPE_WEBHOOK_SECRET (.env), puis redémarrer npm run dev.

import "dotenv/config";
import { spawn } from "node:child_process";
import { verifierCleStripe } from "../src/lib/stripe";

// Les événements de la section 3.5 du cahier : ajouter ici un type quand le webhook en traite un
// nouveau (src/lib/webhooks-stripe.ts).
const EVENEMENTS = [
  "checkout.session.completed",
  "checkout.session.expired",
  "invoice.paid",
  "invoice.payment_failed",
  "customer.subscription.updated",
  "customer.subscription.deleted",
  "charge.refunded",
];

const cle = verifierCleStripe(); // clé de test seulement
const cli = spawn(
  "stripe",
  [
    "listen",
    "--api-key",
    cle,
    "--events",
    EVENEMENTS.join(","),
    "--forward-to",
    "localhost:3000/api/webhooks/stripe",
  ],
  { stdio: "inherit" },
);

cli.on("error", () => {
  console.error("Stripe CLI introuvable : installez-la (winget install Stripe.StripeCLI) puis relancez.");
  process.exitCode = 1;
});
cli.on("exit", (code) => {
  process.exitCode = code ?? 0;
});
