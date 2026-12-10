// Communication aux Amis du Rûcher (US-18, #98), écrite par l'administrateur dans /admin.
// Fonction PURE : mêmes conventions que les reçus (src/lib/courriels/recu.ts) : tableaux, styles en
// ligne, textes échappés. Le message de l'administrateur est du texte simple : jamais de HTML.
//
// Loi canadienne anti-pourriel : chaque courriel nomme l'expéditeur, donne ses coordonnées et un lien
// vers « Mon compte », où l'Ami peut refuser les communications (urlPreferences).

import { paragraphes } from "@/lib/communication";
import { ORGANISME } from "@/lib/organisme";
import { COULEURS, echapperHtml, type ClientRecu, type CourrielRecu } from "./recu";

export type CodeAnnonce = { code: string; pourcentage: number; expireLe: Date };

export type ContenuCommunication = {
  sujet: string;
  message: string;
  code: CodeAnnonce | null; // offre exclusive facultative (code promo réservé aux Amis, US-19)
};

const formateurDate = new Intl.DateTimeFormat("fr-CA", { dateStyle: "long", timeZone: "America/Toronto" });

export function genererCommunication(
  contenu: ContenuCommunication,
  destinataire: ClientRecu,
  urlPreferences: string,
): CourrielRecu {
  const sujet = contenu.sujet;
  const salutation = `Bonjour ${destinataire.prenom},`;
  const blocs = paragraphes(contenu.message);
  const offre = contenu.code
    ? {
        titre: `Votre code promo : ${contenu.code.code}`,
        detail: `${contenu.code.pourcentage} % de rabais sur votre prochaine commande, réservé aux Amis du Rûcher, valide jusqu'au ${formateurDate.format(contenu.code.expireLe)}. Saisissez-le dans votre panier, sous « Code promo ».`,
      }
    : null;
  const raison = "Vous recevez ce courriel parce que vous êtes membre des Amis du Rûcher.";
  const desabonnement = "Pour ne plus recevoir nos communications, sans annuler votre abonnement, décochez la case dans « Mon compte » :";
  const piedDePage = `Envoyé à ${destinataire.courriel}`;

  // ─── Version texte ───
  const texte = [
    `${ORGANISME.nom} — Amis du Rûcher`,
    "",
    salutation,
    "",
    blocs.map((lignes) => lignes.join("\n")).join("\n\n"),
    ...(offre ? ["", offre.titre, offre.detail] : []),
    "",
    `Une question? Écrivez-nous à ${ORGANISME.courriel}.`,
    "",
    "—",
    raison,
    `${desabonnement} ${urlPreferences}`,
    "",
    `${ORGANISME.nom} · ${ORGANISME.adresse}, ${ORGANISME.ville}`,
    piedDePage,
  ].join("\n");

  // ─── Version HTML ───
  const e = echapperHtml;
  const corps = blocs
    .map((lignes) => `<p style="margin:0 0 16px;">${lignes.map(e).join("<br>")}</p>`)
    .join("\n        ");
  const html = `<!DOCTYPE html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${e(sujet)}</title>
</head>
<body style="margin:0;padding:0;background:${COULEURS.gris};font-family:Arial,Helvetica,sans-serif;color:${COULEURS.encre};">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${COULEURS.gris};">
  <tr><td align="center" style="padding:24px 12px;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#ffffff;border-radius:8px;overflow:hidden;">
      <tr><td style="background:${COULEURS.ambre};padding:20px 24px;border-bottom:3px solid ${COULEURS.encre};">
        <h1 style="margin:0;font-size:22px;">${e(ORGANISME.nom)}</h1>
        <p style="margin:4px 0 0;font-size:14px;">Amis du Rûcher</p>
      </td></tr>
      <tr><td style="padding:24px;font-size:15px;line-height:1.5;">
        <p style="margin:0 0 16px;">${e(salutation)}</p>
        ${corps}
        ${
          offre
            ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${COULEURS.miel};border:2px dashed ${COULEURS.encre};border-radius:6px;margin:4px 0 20px;">
          <tr><td style="padding:14px 16px;text-align:center;">
            <strong style="font-size:18px;">${e(offre.titre)}</strong><br>
            ${e(offre.detail)}
          </td></tr>
        </table>`
            : ""
        }
        <p style="margin:0;">Une question? Écrivez-nous à <a href="mailto:${e(ORGANISME.courriel)}" style="color:${COULEURS.bruleTexte};">${e(ORGANISME.courriel)}</a>.</p>
      </td></tr>
      <tr><td style="background:${COULEURS.miel};padding:12px 24px;font-size:12px;text-align:center;">
        ${e(raison)}<br>
        ${e(desabonnement)} <a href="${e(urlPreferences)}" style="color:${COULEURS.encre};">gérer mes communications</a>.<br><br>
        ${e(ORGANISME.nom)} · ${e(ORGANISME.adresse)}, ${e(ORGANISME.ville)}<br>
        ${e(piedDePage)}
      </td></tr>
    </table>
  </td></tr>
</table>
</body>
</html>`;

  return { sujet, html, texte };
}
