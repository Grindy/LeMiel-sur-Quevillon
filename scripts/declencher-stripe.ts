// Déclenche un événement de test de Stripe dans le compte de la clé de .env (#62).
// Usage : npm run stripe:declencher -- checkout.session.completed
//
// Comme stripe:ecouter, la clé de .env est passée à la Stripe CLI (--api-key) : l'événement est créé
// dans le même compte que celui écouté, quel que soit le compte connecté avec « stripe login ».

import "dotenv/config";
import { spawn } from "node:child_process";
import { verifierCleStripe } from "../src/lib/stripe";

const [evenement, ...options] = process.argv.slice(2);
if (!evenement) {
  console.error("Usage : npm run stripe:declencher -- <événement>   (ex. checkout.session.completed)");
  process.exit(1);
}

const cli = spawn("stripe", ["trigger", evenement, ...options, "--api-key", verifierCleStripe()], {
  stdio: "inherit",
});

cli.on("error", () => {
  console.error("Stripe CLI introuvable : installez-la (winget install Stripe.StripeCLI) puis relancez.");
  process.exitCode = 1;
});
cli.on("exit", (code) => {
  process.exitCode = code ?? 0;
});
