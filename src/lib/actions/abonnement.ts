"use server";

// « Je m'abonne! » sur la page des Amis du Rûcher (US-11, #78) : crée la session Stripe Checkout en
// mode abonnement et renvoie l'adresse de la page de paiement. Le navigateur y est envoyé par le
// bouton (navigation complète, comme « Payer ma commande »).

import { MESSAGE_TROP_DE_REQUETES } from "@/lib/limite-requetes";
import { etatDemo } from "@/lib/mode-demo";
import { origineDuSite } from "@/lib/origine";
import { creerSessionAbonnement, MESSAGE_MODE_DEMO } from "@/lib/services/abonnement";
import { requetePermise } from "@/lib/services/limite-requetes";
import { obtenirSession } from "@/lib/session";

export type ResultatAbonnement = { ok: true; message: string; urlPaiement: string } | { ok: false; message: string };

export async function sAbonner(): Promise<ResultatAbonnement> {
  const session = await obtenirSession();
  if (!session) return { ok: false, message: "Connectez-vous pour devenir un Ami du Rûcher." };
  // Mode démo : refusé avant la limite, qui écrirait sinon dans la BD partagée pour un utilisateur
  // qui n'y existe pas (revue #156). creerSessionAbonnement le refuse aussi.
  if (etatDemo()) return { ok: false, message: MESSAGE_MODE_DEMO };
  // ENF-04 : 10 « Je m'abonne! » par minute au plus (chaque essai appelle Stripe plusieurs fois).
  // Le bouton « Gérer mon abonnement » (#81) devra utiliser la même limite.
  if (!(await requetePermise("abonnement", session.utilisateur.id))) {
    return { ok: false, message: MESSAGE_TROP_DE_REQUETES };
  }

  try {
    const resultat = await creerSessionAbonnement({ utilisateur: session.utilisateur, origine: await origineDuSite() });
    if (!resultat.ok) return resultat;
    return { ok: true, urlPaiement: resultat.url, message: "Redirection vers la page de paiement…" };
  } catch (erreur) {
    console.error(`Session d'abonnement de ${session.utilisateur.id} impossible :`, erreur);
    return { ok: false, message: "L'abonnement n'a pas pu être préparé. Veuillez réessayer." };
  }
}
