// Webhook de Stripe (#62) : point d'entrée de tous les événements de la section 3.5 du cahier.
// - RM-15 : la signature est vérifiée avec STRIPE_WEBHOOK_SECRET; sans signature valide, rien n'est
//   traité (une commande n'est jamais marquée payée autrement).
// - RM-14 et ENF-07 : voir src/lib/webhooks-stripe.ts (idempotence, tâches lentes après la réponse).
// En local : « npm run stripe:ecouter » relaie les événements de test ici.
// En déploiement : Stripe → Developers → Webhooks → endpoint https://<domaine>/api/webhooks/stripe,
// avec les événements de la section 3.5 et la version d'API VERSION_API_STRIPE.

import { after, type NextRequest } from "next/server";
import Stripe from "stripe";
import { env } from "@/lib/env";
import { traiterEvenementStripe } from "@/lib/webhooks-stripe";

export async function POST(requete: NextRequest) {
  let secret: string;
  try {
    secret = env("STRIPE_WEBHOOK_SECRET");
  } catch (erreur) {
    console.error("Webhook Stripe :", erreur);
    return new Response("Webhook non configuré", { status: 500 }); // Stripe réessaiera
  }

  const signature = requete.headers.get("stripe-signature");
  if (!signature) return new Response("Signature absente", { status: 400 });

  // Le corps BRUT est nécessaire pour vérifier la signature (pas requete.json())
  const corps = await requete.text();
  let evenement: Stripe.Event;
  try {
    // Méthode statique : la vérification n'a besoin que du secret du webhook, pas de la clé d'API.
    // Une clé d'API absente ou invalide ne peut donc pas passer pour une « Signature invalide ».
    evenement = Stripe.webhooks.constructEvent(corps, signature, secret);
  } catch (erreur) {
    console.error("Webhook Stripe : signature refusée :", erreur);
    return new Response("Signature invalide", { status: 400 });
  }

  try {
    const { resultat, taches } = await traiterEvenementStripe(evenement);
    // Courriels, etc. : après la réponse, pour répondre à Stripe en moins de 5 s (ENF-07).
    // Une tâche qui échoue est seulement journalisée : l'événement est déjà traité en BD.
    for (const tache of taches) {
      after(() =>
        tache().catch((erreur) => console.error(`Webhook Stripe : tâche de ${evenement.id} en échec :`, erreur)),
      );
    }
    return new Response(resultat, { status: 200 });
  } catch (erreur) {
    console.error(`Webhook Stripe : traitement de ${evenement.id} (${evenement.type}) en échec :`, erreur);
    return new Response("Erreur de traitement", { status: 500 }); // transaction annulée, Stripe réessaiera
  }
}
