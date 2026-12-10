// Crée dans Stripe les taux de taxes de l'abonnement « Amis du Rûcher » (US-11, #78, RM-17) :
// TPS 5 % et TVQ 9,975 %, exclusives (ajoutées au prix de 3,00 $). En mode abonnement, Stripe
// n'accepte pas de lignes de taxes séparées comme pour une commande : les taux sont des objets
// TaxRate, appliqués à la session seulement quand le seuil de 30 000 $ est dépassé.
// Usage : npm run stripe:taxes
//
// Idempotent : chaque taux est retrouvé par sa métadonnée « cle ». Relancer le script (ou le lancer
// avec la clé d'un autre compte de test) ne crée pas de doublon : il affiche les taux existants.
// Copier les lignes STRIPE_TAXE_TPS=… et STRIPE_TAXE_TVQ=… affichées dans .env (et dans Vercel).
//
// Lancé avec la condition « react-server » pour pouvoir importer un module marqué « server-only ».

import "dotenv/config";
import type Stripe from "stripe";
import { stripe } from "../src/lib/stripe";

type Taux = {
  cle: string; // metadata.cle : identifiant stable du taux, d'un compte à l'autre
  variable: string;
  parametres: Stripe.TaxRateCreateParams;
};

// Mêmes taux que src/lib/taxes.ts (TAUX_TPS, TAUX_TVQ)
const TAUX: Taux[] = [
  {
    cle: "lmsq_tps",
    variable: "STRIPE_TAXE_TPS",
    parametres: {
      display_name: "TPS",
      description: "Taxe sur les produits et services (5 %)",
      percentage: 5,
      inclusive: false,
      country: "CA",
      jurisdiction: "CA",
      tax_type: "gst",
    },
  },
  {
    cle: "lmsq_tvq",
    variable: "STRIPE_TAXE_TVQ",
    parametres: {
      display_name: "TVQ",
      description: "Taxe de vente du Québec (9,975 %)",
      percentage: 9.975,
      inclusive: false,
      country: "CA",
      state: "QC",
      jurisdiction: "QC",
      tax_type: "qst",
    },
  },
];

// Un taux existant doit correspondre à ce qui est attendu (un TaxRate ne peut pas être modifié)
function estConforme(existant: Stripe.TaxRate, attendu: Taux): boolean {
  return existant.percentage === attendu.parametres.percentage && existant.inclusive === false;
}

async function main() {
  // Les taux actifs du compte : il y en a peu, une page suffit
  const { data } = await stripe().taxRates.list({ active: true, limit: 100 });
  const lignes: string[] = [];

  for (const attendu of TAUX) {
    let taux = data.find((t) => t.metadata?.cle === attendu.cle);
    if (taux) {
      console.log(`Le taux ${taux.display_name} existe déjà : ${taux.percentage} %.`);
      if (!estConforme(taux, attendu)) {
        console.error(
          `Ce taux ne correspond pas à ${attendu.parametres.percentage} % exclusif. Archivez-le dans Stripe (Product catalog → Tax rates) puis relancez le script.`,
        );
        process.exitCode = 1;
        return;
      }
    } else {
      taux = await stripe().taxRates.create({ ...attendu.parametres, metadata: { cle: attendu.cle } });
      console.log(`Taux créé : ${taux.display_name} ${taux.percentage} %.`);
    }
    lignes.push(`${attendu.variable}=${taux.id}`);
    const actuelle = process.env[attendu.variable];
    if (actuelle && actuelle !== taux.id) {
      console.log(`(La valeur actuelle de .env, ${actuelle}, est différente : remplacez-la.)`);
    }
  }

  console.log("\nAjoutez ces lignes dans .env (et dans les variables de Vercel) :");
  for (const ligne of lignes) console.log(ligne);
}

main().catch((erreur) => {
  console.error(erreur instanceof Error ? erreur.message : erreur);
  process.exitCode = 1;
});
