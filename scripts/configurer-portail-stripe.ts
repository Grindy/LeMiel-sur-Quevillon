// Configure le portail client de Stripe pour l'abonnement « Amis du Rûcher » (US-12, #80).
// Usage : npm run stripe:portail
//
// Ce que le client peut faire dans le portail :
// - changer sa carte (US-12);
// - annuler son abonnement : à la FIN de la période payée, sans remboursement au prorata (RM-09).
//   Le statut d'Ami du Rûcher est conservé jusque-là (webhooks customer.subscription.updated et
//   .deleted, section 3.5 du cahier);
// - consulter ses factures.
// Ce qu'il ne peut PAS faire : changer de plan (il n'y en a qu'un) ni modifier son courriel ou son
// adresse chez Stripe (le courriel vient de Clerk et l'adresse de livraison est gérée sur le site).
//
// Idempotent : la configuration est retrouvée par sa métadonnée « lmsq ». Relancer le script
// réapplique les réglages ci-dessous (utile après un changement dans ce fichier) au lieu d'en créer
// une deuxième. Avec la clé d'un autre membre (autre compte de test), il crée la sienne.
// Copier la ligne STRIPE_PORTAIL_CONFIG=… affichée dans .env (et dans Vercel) : la session du
// portail (#81) la passe à Stripe.
//
// Lancé avec la condition « react-server » pour pouvoir importer un module marqué « server-only ».

import "dotenv/config";
import type Stripe from "stripe";
import { stripe } from "../src/lib/stripe";

const METADONNEE = { lmsq: "portail-amis-du-rucher" };

const REGLAGES = {
  business_profile: {
    // 60 caractères au plus (limite de Stripe)
    headline: "LeMiel-sur-Quévillon : votre abonnement Amis du Rûcher",
  },
  features: {
    payment_method_update: { enabled: true },
    subscription_cancel: {
      enabled: true,
      mode: "at_period_end", // RM-09 : l'annulation prend effet à la fin de la période payée
      proration_behavior: "none", // RM-09 : aucun remboursement au prorata
    },
    subscription_update: { enabled: false },
    invoice_history: { enabled: true },
    customer_update: { enabled: false },
  },
  metadata: METADONNEE,
} satisfies Stripe.BillingPortal.ConfigurationCreateParams;

// Les réglages lus chez Stripe correspondent-ils à ceux de ce fichier ?
function estConforme(config: Stripe.BillingPortal.Configuration): boolean {
  const f = config.features;
  return (
    config.active &&
    f.payment_method_update.enabled &&
    f.subscription_cancel.enabled &&
    f.subscription_cancel.mode === "at_period_end" &&
    f.subscription_cancel.proration_behavior === "none" &&
    !f.subscription_update.enabled &&
    f.invoice_history.enabled &&
    !f.customer_update.enabled
  );
}

async function trouverConfiguration(): Promise<Stripe.BillingPortal.Configuration | undefined> {
  for await (const config of stripe().billingPortal.configurations.list({ active: true, limit: 100 })) {
    if (config.metadata?.lmsq === METADONNEE.lmsq) return config;
  }
  return undefined;
}

async function main() {
  const existante = await trouverConfiguration();
  const config = existante
    ? await stripe().billingPortal.configurations.update(existante.id, REGLAGES)
    : await stripe().billingPortal.configurations.create(REGLAGES);
  console.log(existante ? "Configuration du portail mise à jour." : "Configuration du portail créée.");

  if (!estConforme(config)) {
    console.error("Stripe n'a pas appliqué tous les réglages : vérifiez la configuration dans le tableau de bord.");
    process.exitCode = 1;
    return;
  }
  console.log("Carte modifiable, annulation à la fin de la période sans remboursement, factures visibles.");

  console.log("\nAjoutez cette ligne dans .env (et dans les variables de Vercel) :");
  console.log(`STRIPE_PORTAIL_CONFIG=${config.id}`);
  if (process.env.STRIPE_PORTAIL_CONFIG && process.env.STRIPE_PORTAIL_CONFIG !== config.id) {
    console.log(`(La valeur actuelle de .env, ${process.env.STRIPE_PORTAIL_CONFIG}, est différente : remplacez-la.)`);
  }
}

main().catch((erreur) => {
  console.error(erreur instanceof Error ? erreur.message : erreur);
  process.exitCode = 1;
});
