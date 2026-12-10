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

export type ContenuCourriel = {
  from: string;
  to: string | string[];
  subject: string;
  html: string;
  text: string;
  replyTo?: string;
};

// « recu-<id> » → « recu-<id>-<16 caractères hexadécimaux> » (Resend : 256 caractères au plus)
export function cleIdempotenceContenu(cle: string, contenu: ContenuCourriel): string {
  const empreinte = createHash("sha256")
    .update(
      JSON.stringify([
        contenu.from,
        [contenu.to].flat(),
        contenu.subject,
        contenu.html,
        contenu.text,
        contenu.replyTo ?? null,
      ]),
    )
    .digest("hex")
    .slice(0, 16);
  return `${cle}-${empreinte}`;
}
