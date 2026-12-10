import "server-only";

// Envoi de courriels par Resend (#70) : reçus (#71, #72), copie au bénévole livreur (#73),
// avis d'échec de paiement (#83) et communications aux Amis du Rûcher (#98).
//
// Variables d'environnement (voir CLAUDE.md) :
// - RESEND_API_KEY      : clé d'API Resend. Absente en développement → le courriel est affiché
//                         dans la console au lieu d'être envoyé. Absente en production → erreur.
// - COURRIEL_EXPEDITEUR : « Nom <adresse> » de l'expéditeur. Sans domaine vérifié dans Resend,
//                         seule l'adresse de démonstration onboarding@resend.dev est permise, et
//                         Resend n'envoie alors QU'À l'adresse du propriétaire du compte.
// - COURRIEL_LIVRAISON  : adresse du bénévole livreur (#73).

import { Resend } from "resend";
import { cleIdempotenceContenu } from "@/lib/cle-idempotence";

export const EXPEDITEUR_DEMO = "LeMiel-sur-Quévillon <onboarding@resend.dev>";

export type Courriel = {
  a: string | string[];
  sujet: string;
  html: string;
  texte: string; // version texte, pour les lecteurs de courriel sans HTML et l'accessibilité
  repondreA?: string;
  // Clé unique (ex. « recu-<id> ») : Resend n'envoie qu'une fois le même courriel, même si un
  // webhook est rejoué (#72, #74). Valide 24 h chez Resend. Une empreinte du contenu y est ajoutée
  // (cleIdempotenceContenu, revue #158) : un courriel corrigé, renvoyé depuis /admin, a une autre clé.
  cleIdempotence?: string;
};

export type ResultatEnvoi = { mode: "envoye"; id: string } | { mode: "console" };

let client: Resend | undefined;

export async function envoyerCourriel(courriel: Courriel): Promise<ResultatEnvoi> {
  const cle = process.env.RESEND_API_KEY;

  if (!cle) {
    if (process.env.NODE_ENV === "production") {
      throw new Error("RESEND_API_KEY est manquante : impossible d'envoyer des courriels en production.");
    }
    console.info(
      `[courriel non envoyé : RESEND_API_KEY absente]\nÀ : ${[courriel.a].flat().join(", ")}\nSujet : ${courriel.sujet}\n\n${courriel.texte}`,
    );
    return { mode: "console" };
  }

  client ??= new Resend(cle);
  const contenu = {
    from: process.env.COURRIEL_EXPEDITEUR || EXPEDITEUR_DEMO,
    to: courriel.a,
    subject: courriel.sujet,
    html: courriel.html,
    text: courriel.texte,
    replyTo: courriel.repondreA,
  };
  const { data, error } = await client.emails.send(
    contenu,
    courriel.cleIdempotence ? { idempotencyKey: cleIdempotenceContenu(courriel.cleIdempotence, contenu) } : undefined,
  );

  if (error || !data) {
    throw new Error(`Échec de l'envoi du courriel « ${courriel.sujet} » : ${error?.message ?? "réponse vide"}`);
  }
  return { mode: "envoye", id: data.id };
}

// Adresse du bénévole livreur (US-07, #73)
export function courrielLivraison(): string {
  const adresse = process.env.COURRIEL_LIVRAISON;
  if (!adresse) throw new Error("COURRIEL_LIVRAISON est manquante : adresse du bénévole livreur requise.");
  return adresse;
}
