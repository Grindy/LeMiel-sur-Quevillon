// Vérifie la configuration de Stripe (#58) : clé de test présente et acceptée par Stripe.
// Usage : npm run stripe:essai
// Lit le solde du compte (lecture seule, aucun paiement ni objet créé) et affiche le mode et la devise.
//
// Lancé avec la condition « react-server » pour pouvoir importer un module marqué « server-only ».

import "dotenv/config";
import { stripe, VERSION_API_STRIPE } from "../src/lib/stripe";

async function main() {
  const solde = await stripe().balance.retrieve();
  const devises = solde.available.map((s) => s.currency.toUpperCase()).join(", ") || "aucune";
  console.log(`Stripe répond (${solde.livemode ? "MODE RÉEL" : "mode test"}, API ${VERSION_API_STRIPE}).`);
  // Doit être le même compte que celui de la Stripe CLI (« stripe listen » l'affiche), sinon les
  // webhooks des paiements créés avec cette clé ne sont pas relayés en local
  const compte = await stripe().accounts.retrieveCurrent();
  console.log(`Compte de la clé : ${compte.settings?.dashboard.display_name ?? "(sans nom)"} (${compte.id}).`);
  console.log(`Devises du solde : ${devises}.`);
  if (process.env.STRIPE_WEBHOOK_SECRET) {
    console.log("STRIPE_WEBHOOK_SECRET est définie.");
  } else {
    console.log("STRIPE_WEBHOOK_SECRET est absente : lancez « npm run stripe:ecouter » et copiez le secret « whsec_… » affiché.");
  }
}

main().catch((erreur) => {
  console.error(erreur instanceof Error ? erreur.message : erreur);
  process.exitCode = 1;
});
