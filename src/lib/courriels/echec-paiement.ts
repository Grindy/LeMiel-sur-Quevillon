// Avis d'échec du paiement mensuel des Amis du Rûcher (US-13, #83), envoyé par le webhook
// invoice.payment_failed au premier refus d'un renouvellement (avisEchecPaiement). Le courriel de
// Stripe pour une carte refusée reste désactivé (docs/stripe.md, section 7) : un seul avis par échec.
// Fonction PURE : mêmes conventions que les reçus (src/lib/courriels/recu.ts) : tableaux, styles en
// ligne, textes échappés.

import { formaterPrix } from "@/lib/format";
import { ORGANISME } from "@/lib/organisme";
import { COULEURS, echapperHtml, type ClientRecu, type CourrielRecu } from "./recu";

export type FactureRefusee = {
  totalEnCents: number;
  graceJusquA: Date | null; // fin de la période de grâce de 7 jours (RM-05)
  urlFacture: string | null; // facture hébergée par Stripe : on peut la payer avec une autre carte
};

const formateurDate = new Intl.DateTimeFormat("fr-CA", { dateStyle: "long", timeZone: "America/Toronto" });
const prix = (cents: number) => formaterPrix(cents).replace(/\s/g, " ");

export function genererAvisEchecPaiement(facture: FactureRefusee, client: ClientRecu): CourrielRecu {
  const sujet = `Paiement refusé — Abonnement Amis du Rûcher — ${ORGANISME.nom}`;
  const salutation = `Bonjour ${client.prenom},`;
  const montant = `${prix(facture.totalEnCents)} CAD`;
  const introduction = `Le paiement mensuel de votre abonnement aux Amis du Rûcher (${montant}) a été refusé par votre banque ou votre carte est expirée.`;
  const grace = facture.graceJusquA
    ? `Vous restez un Ami du Rûcher jusqu'au ${formateurDate.format(facture.graceJusquA)}.`
    : "Vous restez un Ami du Rûcher pendant 7 jours.";
  const action =
    "Pour garder votre abonnement, mettez votre carte à jour avant cette date : connectez-vous à notre site, ouvrez « Mon compte », puis cliquez sur « Gérer mon abonnement ».";
  const payerFacture = "Vous pouvez aussi payer cette facture tout de suite avec une autre carte :";
  const relances =
    "Nous réessaierons le paiement automatiquement au cours des prochains jours. Si tous les essais échouent, votre abonnement sera annulé et vous ne recevrez plus nos communications et nos offres réservées aux Amis du Rûcher.";
  const piedDePage = `Avis envoyé à ${client.courriel}`;

  // ─── Version texte ───
  const texte = [
    `${ORGANISME.nom} — Paiement refusé`,
    "",
    salutation,
    "",
    introduction,
    "",
    grace,
    action,
    ...(facture.urlFacture ? ["", `${payerFacture} ${facture.urlFacture}`] : []),
    "",
    relances,
    "",
    `Une question? Écrivez-nous à ${ORGANISME.courriel}.`,
    "",
    `${ORGANISME.nom} · ${ORGANISME.ville}`,
    piedDePage,
  ].join("\n");

  // ─── Version HTML ───
  const e = echapperHtml;
  const html = `<!DOCTYPE html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${e(sujet)}</title>
</head>
<body style="margin:0;padding:0;background:${COULEURS.gris};font-family:Arial,Helvetica,sans-serif;color:${COULEURS.encre};">
<div style="display:none;max-height:0;overflow:hidden;">${e(grace)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${COULEURS.gris};">
  <tr><td align="center" style="padding:24px 12px;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#ffffff;border-radius:8px;overflow:hidden;">
      <tr><td style="background:${COULEURS.ambre};padding:20px 24px;border-bottom:3px solid ${COULEURS.encre};">
        <h1 style="margin:0;font-size:22px;">${e(ORGANISME.nom)}</h1>
        <p style="margin:4px 0 0;font-size:14px;">Paiement de votre abonnement refusé</p>
      </td></tr>
      <tr><td style="padding:24px;font-size:15px;line-height:1.5;">
        <p style="margin:0 0 12px;">${e(salutation)}</p>
        <p style="margin:0 0 20px;">${e(introduction)}</p>

        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${COULEURS.gris};border-radius:6px;margin-bottom:20px;">
          <tr><td style="padding:12px 16px;">
            <strong>${e(grace)}</strong><br>
            ${e(action)}
          </td></tr>
        </table>
        ${facture.urlFacture ? `<p style="margin:0 0 20px;">${e(payerFacture)} <a href="${e(facture.urlFacture)}" style="color:${COULEURS.bruleTexte};">payer la facture</a>.</p>` : ""}

        <p style="margin:0 0 20px;">${e(relances)}</p>
        <p style="margin:0;">Une question? Écrivez-nous à <a href="mailto:${e(ORGANISME.courriel)}" style="color:${COULEURS.bruleTexte};">${e(ORGANISME.courriel)}</a>.</p>
      </td></tr>
      <tr><td style="background:${COULEURS.miel};padding:12px 24px;font-size:12px;text-align:center;">
        ${e(ORGANISME.nom)} · ${e(ORGANISME.ville)}<br>
        ${e(piedDePage)}
      </td></tr>
    </table>
  </td></tr>
</table>
</body>
</html>`;

  return { sujet, html, texte };
}
