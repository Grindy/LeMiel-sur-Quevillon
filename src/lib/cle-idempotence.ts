// Clé d'idempotence envoyée à Resend (revue #158). Fonction PURE, testée par Vitest; utilisée par
// envoyerCourriel() (src/lib/courriel.ts).
//
// Resend garde une clé 24 h et refuse (409 invalid_idempotent_request) la même clé avec un contenu
// différent. Sa documentation ne dit pas si un envoi REFUSÉ (ex. expéditeur non vérifié) compte : si
// oui, « Renvoyer » dans /admin échouerait pendant 24 h après la correction de la configuration,
// puisque le contenu corrigé (expéditeur, destinataire, réponse) diffère du premier essai.
// La clé finale comprend donc une empreinte du contenu exact :
// - même courriel (webhook rejoué, deux envois qui se croisent) → même clé → un seul envoi;
// - courriel corrigé → autre clé → envoyé, sans 409.

import { createHash } from "node:crypto";
import type { DonneesCommunication } from "./communication";

export type ContenuCourriel = {
  from: string;
  to: string | string[];
  subject: string;
  html: string;
  text: string;
  replyTo?: string;
};

// « recu-<id> » → « recu-<id>-<16 caractères hexadécimaux> » (Resend : 256 caractères au plus).
// Un tableau (paquet d'un envoi groupé, US-18) donne l'empreinte de tous ses courriels, dans l'ordre.
export function cleIdempotenceContenu(cle: string, contenu: ContenuCourriel | ContenuCourriel[]): string {
  const donnees = Array.isArray(contenu) ? JSON.stringify(contenu.map(champs)) : JSON.stringify(champs(contenu));
  const empreinte = createHash("sha256").update(donnees).digest("hex").slice(0, 16);
  return `${cle}-${empreinte}`;
}

function champs(contenu: ContenuCourriel) {
  return [contenu.from, [contenu.to].flat(), contenu.subject, contenu.html, contenu.text, contenu.replyTo ?? null];
}

// Communication aux Amis du Rûcher (#168) : empreinte du contenu (SHA-256) notée dans
// EnvoiCommunication. Même sujet, même message et même code promo = même communication. Calculée sur
// les données validées (espaces et retours de ligne déjà normalisés par validerCommunication) : un
// espace de plus à la fin du sujet ne crée pas une autre communication.
// Ici et non dans src/lib/communication.ts, que le composant client CommunicationAmis importe : node:crypto
// y ajouterait un polyfill au JavaScript de /admin (revue #169).
export function empreinteCommunication({ sujet, message, codePromoId }: DonneesCommunication): string {
  return createHash("sha256").update(JSON.stringify([sujet, message, codePromoId])).digest("hex");
}
