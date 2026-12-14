// Expire une session Stripe Checkout sans attendre 31 minutes, pour tester checkout.session.expired
// (RM-02, #173) : la commande passe à ANNULEE et ses produits reviennent en stock.
// Usage :
//   npm run stripe:expirer                  affiche les sessions de paiement ouvertes
//   npm run stripe:expirer -- cs_test_...   expire cette session
// « npm run dev » et « npm run stripe:ecouter » doivent être ouverts pour que le site reçoive l'événement.

import "dotenv/config";
import { z } from "zod";
import { stripe } from "../src/lib/stripe";

const schemaSession = z.string().regex(/^cs_test_\w+$/, "L'identifiant doit commencer par cs_test_.");

async function main() {
  const argument = process.argv[2];
  if (!argument) {
    const { data } = await stripe().checkout.sessions.list({ status: "open", limit: 20 });
    if (data.length === 0) console.log("Aucune session ouverte : cliquez d'abord sur « Payer ma commande ».");
    for (const s of data) {
      const total = ((s.amount_total ?? 0) / 100).toFixed(2).replace(".", ",");
      console.log(`${s.id}  ${s.mode}  ${total} $  commande ${s.metadata?.commandeId ?? "—"}`);
    }
    return;
  }

  const id = schemaSession.safeParse(argument);
  if (!id.success) throw new Error(id.error.issues[0].message);
  const session = await stripe().checkout.sessions.expire(id.data);
  console.log(`Session ${session.id} : ${session.status}. Stripe envoie checkout.session.expired au webhook.`);
}

main().catch((erreur) => {
  console.error(erreur instanceof Error ? erreur.message : erreur);
  process.exitCode = 1;
});
