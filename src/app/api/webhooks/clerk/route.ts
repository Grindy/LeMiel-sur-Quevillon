// Webhook de Clerk (#39) : crée ou met à jour la fiche Utilisateur quand un compte est créé ou
// modifié chez Clerk. La signature (Svix) est vérifiée avec CLERK_WEBHOOK_SIGNING_SECRET.
// user.deleted anonymise la fiche (US-28, ENF-05) : en secours à l'action « Supprimer mes données »
// (si la BD n'a pas pu être mise à jour après la suppression chez Clerk) et quand un compte est
// supprimé depuis le tableau de bord de Clerk.
// À configurer dans Clerk : Configure → Webhooks → https://<domaine>/api/webhooks/clerk,
// événements user.created, user.updated et user.deleted.

import type { NextRequest } from "next/server";
import { verifyWebhook } from "@clerk/nextjs/webhooks";
import { anonymiserUtilisateur, courrielPrincipal, synchroniserUtilisateur } from "@/lib/services/utilisateurs";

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

  // Sans effet si la fiche est déjà anonymisée (l'action l'a fait avant de recevoir l'événement)
  if (evenement.type === "user.deleted" && evenement.data.id) {
    await anonymiserUtilisateur({ clerkId: evenement.data.id });
  }

  // Les autres événements sont ignorés
  return new Response("OK", { status: 200 });
}
