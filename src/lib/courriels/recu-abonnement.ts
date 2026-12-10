// Reçu d'abonnement des Amis du Rûcher (US-11, #79), envoyé à CHAQUE paiement (invoice.paid) :
// - premier paiement (billing_reason « subscription_create ») : variante de bienvenue;
// - renouvellement mensuel : même reçu, sans le mot de bienvenue.
// Le site envoie tous les reçus; ceux de Stripe restent désactivés pour qu'un client ne reçoive
// jamais deux reçus pour le même paiement (docs/stripe.md, section 7). Fonction PURE : mêmes
// conventions que le reçu de commande (src/lib/courriels/recu.ts) : tableaux, styles en ligne,
// textes échappés.

import { formaterPrix } from "@/lib/format";
import { ORGANISME } from "@/lib/organisme";
import { COULEURS, echapperHtml, type ClientRecu, type CourrielRecu } from "./recu";

export type FactureAbonnementRecu = {
  numeroFacture: string | null; // numéro de la facture chez Stripe (ex. « 1A2B3C4D-0001 »)
  payeeLe: Date;
  sousTotalEnCents: number;
  taxesEnCents: number; // TPS et TVQ ensemble (0 sous le seuil de RM-17)
  totalEnCents: number;
  finPeriode: Date; // date du prochain renouvellement
  urlFacture: string | null; // facture hébergée par Stripe (téléchargeable en PDF)
};

const formateurDateHeure = new Intl.DateTimeFormat("fr-CA", {
  dateStyle: "long",
  timeStyle: "short",
  timeZone: "America/Toronto",
});
const formateurDate = new Intl.DateTimeFormat("fr-CA", { dateStyle: "long", timeZone: "America/Toronto" });

const prix = (cents: number) => formaterPrix(cents).replace(/\s/g, " ");

export type OptionsRecuAbonnement = {
  bienvenue: boolean; // premier paiement de l'abonnement
};

export function genererRecuAbonnement(
  facture: FactureAbonnementRecu,
  client: ClientRecu,
  { bienvenue }: OptionsRecuAbonnement,
): CourrielRecu {
  const sujet = bienvenue
    ? `Bienvenue parmi les Amis du Rûcher — Votre reçu — ${ORGANISME.nom}`
    : `Votre reçu — Abonnement Amis du Rûcher — ${ORGANISME.nom}`;
  const titre = bienvenue ? "Bienvenue parmi les Amis du Rûcher" : "Reçu d'abonnement";
  const salutation = `Bonjour ${client.prenom},`;
  const introduction = bienvenue
    ? "Merci de soutenir notre projet apicole local! Votre abonnement aux Amis du Rûcher est actif : vous recevrez nos communications et nos offres réservées aux membres."
    : "Merci de soutenir notre projet apicole local! Votre abonnement aux Amis du Rûcher a été renouvelé. Voici votre reçu.";
  const datePaiement = formateurDateHeure.format(facture.payeeLe);
  const renouvellement = `Prochain renouvellement automatique : le ${formateurDate.format(facture.finPeriode)}.`;
  const gerer =
    // Pas de renvoi au bouton « Gérer mon abonnement » tant que #81 ne le branche pas sur le portail
    // de Stripe (revue #157) : le client écrit à l'organisme.
    `Pour changer votre carte ou annuler, écrivez-nous à ${ORGANISME.courriel}. Une annulation prend effet à la fin du mois payé, sans remboursement.`;
  const conserver = "Conservez ce reçu pour vos dossiers.";
  const piedDePage = `Reçu envoyé à ${client.courriel}`;

  const totaux: { libelle: string; valeur: string }[] = [
    { libelle: "Abonnement mensuel « Amis du Rûcher »", valeur: prix(facture.sousTotalEnCents) },
    ...(facture.taxesEnCents > 0 ? [{ libelle: "TPS et TVQ", valeur: prix(facture.taxesEnCents) }] : []),
  ];
  const total = `${prix(facture.totalEnCents)} CAD`;
  const reference = facture.numeroFacture ? `Facture n° ${facture.numeroFacture}` : "Abonnement Amis du Rûcher";

  // ─── Version texte ───
  const texte = [
    `${ORGANISME.nom} — Reçu`,
    "",
    salutation,
    "",
    introduction,
    "",
    reference,
    `Payée le ${datePaiement} par carte de crédit (Stripe)`,
    "",
    ...totaux.map((t) => `${t.libelle} : ${t.valeur}`),
    `TOTAL : ${total}`,
    ...(facture.urlFacture ? ["", `Votre facture : ${facture.urlFacture}`] : []),
    "",
    renouvellement,
    gerer,
    "",
    `Une question? Écrivez-nous à ${ORGANISME.courriel}.`,
    conserver,
    "",
    `${ORGANISME.nom} · ${ORGANISME.ville}`,
    piedDePage,
  ].join("\n");

  // ─── Version HTML ───
  const e = echapperHtml;
  const totauxHtml = totaux
    .map(
      (t) => `<tr>
          <td style="padding:4px 0;">${e(t.libelle)}</td>
          <td style="padding:4px 0;text-align:right;white-space:nowrap;">${e(t.valeur)}</td>
        </tr>`,
    )
    .join("");

  const html = `<!DOCTYPE html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${e(sujet)}</title>
</head>
<body style="margin:0;padding:0;background:${COULEURS.gris};font-family:Arial,Helvetica,sans-serif;color:${COULEURS.encre};">
<div style="display:none;max-height:0;overflow:hidden;">Abonnement Amis du Rûcher · Total ${e(total)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${COULEURS.gris};">
  <tr><td align="center" style="padding:24px 12px;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#ffffff;border-radius:8px;overflow:hidden;">
      <tr><td style="background:${COULEURS.ambre};padding:20px 24px;border-bottom:3px solid ${COULEURS.encre};">
        <h1 style="margin:0;font-size:22px;">${e(ORGANISME.nom)}</h1>
        <p style="margin:4px 0 0;font-size:14px;">${e(titre)}</p>
      </td></tr>
      <tr><td style="padding:24px;font-size:15px;line-height:1.5;">
        <p style="margin:0 0 12px;">${e(salutation)}</p>
        <p style="margin:0 0 20px;">${e(introduction)}</p>

        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${COULEURS.gris};border-radius:6px;margin-bottom:20px;">
          <tr><td style="padding:12px 16px;">
            <strong style="font-size:17px;">${e(reference)}</strong><br>
            Payée le ${e(datePaiement)} par carte de crédit (Stripe)
          </td></tr>
        </table>

        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 20px;font-size:14px;">
          ${totauxHtml}
          <tr>
            <td style="padding:8px 0 0;border-top:2px solid ${COULEURS.encre};font-size:17px;"><strong>TOTAL</strong></td>
            <td style="padding:8px 0 0;border-top:2px solid ${COULEURS.encre};font-size:17px;text-align:right;white-space:nowrap;"><strong>${e(total)}</strong></td>
          </tr>
        </table>
        ${facture.urlFacture ? `<p style="margin:0 0 20px;"><a href="${e(facture.urlFacture)}" style="color:${COULEURS.bruleTexte};">Voir ou télécharger votre facture</a></p>` : ""}

        <h2 style="margin:0 0 8px;font-size:17px;color:${COULEURS.bruleTexte};">Votre abonnement</h2>
        <p style="margin:0 0 8px;">${e(renouvellement)}</p>
        <p style="margin:0 0 20px;">${e(gerer)}</p>

        <p style="margin:0 0 4px;">Une question? Écrivez-nous à <a href="mailto:${e(ORGANISME.courriel)}" style="color:${COULEURS.bruleTexte};">${e(ORGANISME.courriel)}</a>.</p>
        <p style="margin:0;">${e(conserver)}</p>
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
