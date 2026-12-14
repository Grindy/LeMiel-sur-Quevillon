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
import { env } from "@/lib/env";
import { enPaquets, positionsAcceptees, TAILLE_PAQUET, type CourrielRefuse } from "@/lib/communication";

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
  const cle = env("RESEND_API_KEY");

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
    from: env("COURRIEL_EXPEDITEUR") || EXPEDITEUR_DEMO,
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

// Envoi groupé (communications aux Amis du Rûcher, US-18, #98) : un courriel par destinataire (aucun
// Ami ne voit l'adresse des autres), par paquets de 100 avec l'API batch de Resend. Chaque paquet a
// sa clé d'idempotence, complétée par l'empreinte de son contenu : un double clic ou un nouvel essai
// dans les 24 h n'envoie pas une 2e fois un paquet déjà parti.
// Mode « permissif » de Resend : une adresse refusée (domaine de démonstration comme exemple.com,
// adresse invalide, ou toute adresse autre que celle du propriétaire du compte Resend tant que le
// domaine n'est pas vérifié) n'empêche pas l'envoi aux autres; elle est renvoyée dans `refuses`.
// Si un paquet entier échoue (clé d'API, réseau), les suivants ne partent pas et l'erreur indique
// combien de courriels sont déjà partis.
// apresPaquet (#168) : appelée après chaque paquet avec les positions (dans `courriels`) des courriels
// acceptés, pour les noter avant d'envoyer le paquet suivant. Si elle échoue, l'envoi s'arrête; au
// nouvel essai, le même paquet a la même clé et Resend ne le renvoie pas.
export type ResultatEnvoiGroupe = { envoyes: number; refuses: CourrielRefuse[] };

export async function envoyerCourrielsGroupes(
  courriels: Courriel[],
  cle: string,
  apresPaquet?: (acceptes: number[]) => Promise<void>,
): Promise<ResultatEnvoiGroupe> {
  const cleApi = env("RESEND_API_KEY");
  if (!cleApi) {
    if (process.env.NODE_ENV === "production") {
      throw new Error("RESEND_API_KEY est manquante : impossible d'envoyer des courriels en production.");
    }
    for (const courriel of courriels) {
      console.info(
        `[courriel non envoyé : RESEND_API_KEY absente]\nÀ : ${[courriel.a].flat().join(", ")}\nSujet : ${courriel.sujet}\n\n${courriel.texte}`,
      );
    }
    // Notés comme envoyés aussi : le comportement de #168 se vérifie en développement, sans clé
    await apresPaquet?.(courriels.map((_, position) => position));
    return { envoyes: courriels.length, refuses: [] };
  }

  client ??= new Resend(cleApi);
  const expediteur = env("COURRIEL_EXPEDITEUR") || EXPEDITEUR_DEMO;
  let envoyes = 0;
  const refuses: CourrielRefuse[] = [];
  for (const [i, paquet] of enPaquets(courriels).entries()) {
    const contenu = paquet.map((courriel) => ({
      from: expediteur,
      to: courriel.a,
      subject: courriel.sujet,
      html: courriel.html,
      text: courriel.texte,
      replyTo: courriel.repondreA,
    }));
    const { data, error } = await client.batch.send(contenu, {
      idempotencyKey: cleIdempotenceContenu(`${cle}-${i}`, contenu),
      batchValidation: "permissive",
    });
    if (error || !data) {
      throw new Error(
        `Échec de l'envoi groupé après ${envoyes} courriel(s) sur ${courriels.length} : ${error?.message ?? "réponse vide"}`,
      );
    }
    const refusesDuPaquet = new Set<number>();
    for (const { index, message } of data.errors ?? []) {
      refusesDuPaquet.add(index);
      refuses.push({ courriel: [paquet[index]?.a ?? "?"].flat().join(", "), raison: message });
    }
    envoyes += data.data.length;
    // Les refusés ne sont pas notés : un nouvel essai les reprendra
    await apresPaquet?.(positionsAcceptees(i * TAILLE_PAQUET, paquet.length, refusesDuPaquet));
  }
  if (refuses.length > 0) console.warn("Envoi groupé : adresses refusées par Resend :", refuses);
  return { envoyes, refuses };
}

// Adresse du bénévole livreur (US-07, #73)
export function courrielLivraison(): string {
  const adresse = env("COURRIEL_LIVRAISON");
  if (!adresse) throw new Error("COURRIEL_LIVRAISON est manquante : adresse du bénévole livreur requise.");
  return adresse;
}
