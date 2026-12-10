"use server";

// « Je m'abonne! » sur la page des Amis du Rûcher (US-11, #78) : crée la session Stripe Checkout en
// mode abonnement et renvoie l'adresse de la page de paiement. Le navigateur y est envoyé par le
// bouton (navigation complète, comme « Payer ma commande »).

import { origineDuSite } from "@/lib/origine";
import { creerSessionAbonnement } from "@/lib/services/abonnement";
import { obtenirSession } from "@/lib/session";

export type ResultatAbonnement = { ok: true; message: string; urlPaiement: string } | { ok: false; message: string };

export async function sAbonner(): Promise<ResultatAbonnement> {
  const session = await obtenirSession();
  if (!session) return { ok: false, message: "Connectez-vous pour devenir un Ami du Rûcher." };

  try {
    const resultat = await creerSessionAbonnement({ utilisateur: session.utilisateur, origine: await origineDuSite() });
    if (!resultat.ok) return resultat;
    return { ok: true, urlPaiement: resultat.url, message: "Redirection vers la page de paiement…" };
  } catch (erreur) {
    console.error(`Session d'abonnement de ${session.utilisateur.id} impossible :`, erreur);
    return { ok: false, message: "L'abonnement n'a pas pu être préparé. Veuillez réessayer." };
  }
}
