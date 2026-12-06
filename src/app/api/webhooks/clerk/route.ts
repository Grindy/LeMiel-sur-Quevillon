// Webhook de Clerk (#39) : crée ou met à jour la fiche Utilisateur quand un compte est créé ou
// modifié chez Clerk. La signature (Svix) est vérifiée avec CLERK_WEBHOOK_SIGNING_SECRET.
// À configurer dans Clerk : Configure → Webhooks → https://<domaine>/api/webhooks/clerk,
// événements user.created et user.updated.

import type { NextRequest } from "next/server";
import { verifyWebhook } from "@clerk/nextjs/webhooks";
import { courrielPrincipal, synchroniserUtilisateur } from "@/lib/services/utilisateurs";

export async function POST(requete: NextRequest) {
  let evenement;
  try {
    evenement = await verifyWebhook(requete);
  } catch {
    return new Response("Signature invalide", { status: 400 });
  }

  if (evenement.type === "user.created" || evenement.type === "user.updated") {
    const compte = evenement.data;
    const courriel = courrielPrincipal(compte.email_addresses, compte.primary_email_address_id);
    if (!courriel) return new Response("Compte sans courriel ignoré", { status: 200 });

    await synchroniserUtilisateur({
      clerkId: compte.id,
      courriel,
      prenom: compte.first_name ?? "",
      nom: compte.last_name ?? "",
    });
  }

  // Les autres événements (ex. user.deleted, à traiter avec l'anonymisation, ENF-05) sont ignorés
  return new Response("OK", { status: 200 });
}
