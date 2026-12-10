// Crée dans Stripe le produit et le prix de l'abonnement « Amis du Rûcher » (US-11, #75) :
// 3,00 $ CAD par mois, avant taxes, sans période d'essai.
// Usage : npm run stripe:prix-amis
//
// Idempotent : le prix est retrouvé par sa lookup_key. Relancer le script (ou le lancer avec la clé
// d'un autre membre de l'équipe, dans un autre compte de test) ne crée pas de doublon : il affiche le
// prix existant. Copier la ligne STRIPE_PRICE_AMIS=… affichée dans .env (et dans Vercel).
//
// Lancé avec la condition « react-server » pour pouvoir importer un module marqué « server-only ».

import "dotenv/config";
import type Stripe from "stripe";
import { PRIX_AMIS_EN_CENTS } from "../src/lib/abonnement-checkout";
import { stripe } from "../src/lib/stripe";

const CLE_PRIX = "amis_du_rucher_mensuel"; // lookup_key : identifiant stable du prix, d'un compte à l'autre
const MONTANT_EN_CENTS = PRIX_AMIS_EN_CENTS; // 3,00 $ par mois avant taxes (section 3.4 du cahier)
const DEVISE = "cad";

function decrire(prix: Stripe.Price): string {
  const montant = ((prix.unit_amount ?? 0) / 100).toFixed(2).replace(".", ",");
  return `${montant} $ ${prix.currency.toUpperCase()} par ${prix.recurring?.interval === "month" ? "mois" : prix.recurring?.interval}`;
}

// Le prix existant doit correspondre à ce que le site annonce, sinon on le signale au lieu de l'utiliser
function estConforme(prix: Stripe.Price): boolean {
  return (
    prix.active &&
    prix.unit_amount === MONTANT_EN_CENTS &&
    prix.currency === DEVISE &&
    prix.recurring?.interval === "month" &&
    prix.recurring.interval_count === 1 &&
    !prix.recurring.trial_period_days
  );
}

async function main() {
  const { data } = await stripe().prices.list({ lookup_keys: [CLE_PRIX] });
  let prix = data[0];

  if (prix) {
    console.log(`Le prix existe déjà : ${decrire(prix)}.`);
    if (!estConforme(prix)) {
      console.error(
        `Ce prix ne correspond pas à 3,00 $ CAD par mois sans essai. Archivez-le dans Stripe (Produits) puis relancez le script.`,
      );
      process.exitCode = 1;
      return;
    }
  } else {
    // Produit et prix créés en un seul appel (product_data)
    prix = await stripe().prices.create({
      lookup_key: CLE_PRIX,
      unit_amount: MONTANT_EN_CENTS,
      currency: DEVISE,
      recurring: { interval: "month" }, // aucun essai : trial_period_days n'est pas défini
      tax_behavior: "exclusive", // montant avant taxes (TPS et TVQ selon RM-17 : TaxRate de « npm run stripe:taxes », #78)
      product_data: {
        name: "Amis du Rûcher",
        statement_descriptor: "AMIS DU RUCHER",
      },
    });
    console.log(`Produit et prix créés : ${decrire(prix)}.`);
  }

  console.log("\nAjoutez cette ligne dans .env (et dans les variables de Vercel) :");
  console.log(`STRIPE_PRICE_AMIS=${prix.id}`);
  if (process.env.STRIPE_PRICE_AMIS && process.env.STRIPE_PRICE_AMIS !== prix.id) {
    console.log(`(La valeur actuelle de .env, ${process.env.STRIPE_PRICE_AMIS}, est différente : remplacez-la.)`);
  }
}

main().catch((erreur) => {
  console.error(erreur instanceof Error ? erreur.message : erreur);
  process.exitCode = 1;
});
