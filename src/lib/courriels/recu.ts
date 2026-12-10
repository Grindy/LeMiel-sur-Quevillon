// Gabarit du reçu de commande envoyé par courriel (US-04, #71). Réutilisé pour la copie au
// bénévole livreur (US-07, #73). Fonction PURE : elle reçoit la commande payée (données snapshot,
// RM-07) et renvoie le sujet, la version HTML et la version texte; l'envoi se fait avec
// envoyerCourriel() de src/lib/courriel.ts (#72).
//
// Contenu habituel d'un reçu de commerce en ligne :
// - commerçant et coordonnées; numéro de commande, date de paiement, moyen de paiement;
// - détail des produits (nom, format, saison/année, quantité, prix unitaire, montant);
// - sous-total, rabais, TPS, TVQ et total en dollars canadiens, numéros de taxes s'il y en a;
// - adresse et modalités de livraison; contact pour toute question.
//
// HTML de courriel : mise en page en tableaux et styles en ligne (Gmail, Outlook ignorent
// <style> et le CSS moderne), largeur max. 600 px, textes échappés (noms et adresses saisis
// par les clients).

import type { Commande, LigneCommande } from "@prisma/client";
import { formaterPrix, libelleSaison } from "@/lib/format";
import { ORGANISME } from "@/lib/organisme";

export type CommandeRecu = Pick<
  Commande,
  | "numero"
  | "livraisonNom"
  | "livraisonLigne1"
  | "livraisonLigne2"
  | "livraisonVille"
  | "livraisonCodePostal"
  | "sousTotalEnCents"
  | "rabaisEnCents"
  | "tpsEnCents"
  | "tvqEnCents"
  | "totalEnCents"
  | "creeLe"
  | "payeeLe"
> & {
  livraisonTelephone: string | null; // facultatif
  lignes: Pick<
    LigneCommande,
    "quantite" | "prixUnitaireEnCents" | "nomProduit" | "formatProduit" | "saison" | "annee"
  >[];
};

export type ClientRecu = { prenom: string; courriel: string };

export type OptionsRecu = {
  codePromo?: string; // code appliqué, affiché à côté du rabais
  // Numéros d'inscription aux fichiers de la TPS et de la TVQ : affichés s'ils sont fournis
  // (obligatoires sur un reçu seulement si l'organisme perçoit les taxes, RM-17).
  numeroTps?: string;
  numeroTvq?: string;
  // Copie au bénévole livreur (US-07, #73) : sujet et introduction pour la livraison; si la commande
  // n'a pas de téléphone, le courriel du client est ajouté à l'adresse pour pouvoir le joindre.
  pourLivreur?: boolean;
};

export type CourrielRecu = { sujet: string; html: string; texte: string };

// Couleurs de la marque (globals.css). « bruleTexte » est une version foncée de « brule » (#e57f2e) :
// l'orange de la marque n'a qu'un contraste de 2,8:1 sur blanc, sous le minimum de 4,5:1 (ENF-08).
export const COULEURS = { miel: "#fddd4a", ambre: "#f9ae18", bruleTexte: "#a8541a", encre: "#111111", gris: "#f4f4f4" };

// Dates à l'heure du Québec, peu importe le fuseau du serveur (Vercel est en UTC)
const formateurDate = new Intl.DateTimeFormat("fr-CA", {
  dateStyle: "long",
  timeStyle: "short",
  timeZone: "America/Toronto",
});

export function echapperHtml(texte: string): string {
  return texte
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

// Espaces insécables de Intl (« 61,20 $ ») remplacées pour un rendu prévisible en texte brut
const prix = (cents: number) => formaterPrix(cents).replace(/\s/g, " ");

export function genererRecu(commande: CommandeRecu, client: ClientRecu, options: OptionsRecu = {}): CourrielRecu {
  const datePaiement = formateurDate.format(commande.payeeLe ?? commande.creeLe);
  const livreur = options.pourLivreur === true;
  const sujet = livreur
    ? `Commande n° ${commande.numero} à livrer — ${commande.livraisonNom}`
    : `Votre reçu — Commande n° ${commande.numero} — ${ORGANISME.nom}`;
  const salutation = livreur ? "Bonjour," : `Bonjour ${client.prenom},`;
  const introduction = livreur
    ? "Une nouvelle commande payée est à livrer. Voici le détail."
    : "Merci pour votre commande! Voici votre reçu.";

  const lignes = commande.lignes.map((l) => ({
    nom: l.nomProduit,
    details: `${l.formatProduit} · ${libelleSaison(l.saison)} ${l.annee}`,
    quantite: l.quantite,
    prixUnitaire: prix(l.prixUnitaireEnCents),
    montant: prix(l.prixUnitaireEnCents * l.quantite),
  }));

  const totaux: { libelle: string; valeur: string }[] = [
    { libelle: "Sous-total", valeur: prix(commande.sousTotalEnCents) },
    ...(commande.rabaisEnCents > 0
      ? [
          {
            libelle: options.codePromo ? `Rabais (code ${options.codePromo})` : "Rabais",
            valeur: `−${prix(commande.rabaisEnCents)}`,
          },
        ]
      : []),
    { libelle: "TPS (5 %)", valeur: prix(commande.tpsEnCents) },
    { libelle: "TVQ (9,975 %)", valeur: prix(commande.tvqEnCents) },
  ];
  const total = `${prix(commande.totalEnCents)} CAD`;

  const adresse = [
    commande.livraisonNom,
    commande.livraisonLigne1,
    commande.livraisonLigne2,
    `${commande.livraisonVille} (Québec) ${commande.livraisonCodePostal}`,
    commande.livraisonTelephone ? `Tél. : ${commande.livraisonTelephone}` : null,
    livreur && !commande.livraisonTelephone ? `Courriel du client : ${client.courriel}` : null,
  ].filter((ligne): ligne is string => Boolean(ligne));

  const numerosTaxes = [
    options.numeroTps ? `No TPS : ${options.numeroTps}` : null,
    options.numeroTvq ? `No TVQ : ${options.numeroTvq}` : null,
  ].filter((ligne): ligne is string => ligne !== null);

  const livraison = livreur
    ? "À livrer dans les deux jours ouvrables suivant le paiement."
    : "Votre commande sera livrée par un de nos bénévoles dans les deux jours ouvrables.";
  const conserver = "Conservez ce reçu pour vos dossiers.";
  const piedDePage = livreur ? `Copie du reçu envoyé au client (${client.courriel})` : `Reçu envoyé à ${client.courriel}`;

  // ─── Version texte ───
  const texte = [
    `${ORGANISME.nom} — ${livreur ? "Commande à livrer" : "Reçu"}`,
    "",
    salutation,
    "",
    introduction,
    "",
    `Commande n° ${commande.numero}`,
    `Payée le ${datePaiement} par carte de crédit (Stripe)`,
    "",
    "PRODUITS",
    ...lignes.map((l) => `- ${l.nom} (${l.details}) : ${l.quantite} × ${l.prixUnitaire} = ${l.montant}`),
    "",
    ...totaux.map((t) => `${t.libelle} : ${t.valeur}`),
    `TOTAL : ${total}`,
    ...(numerosTaxes.length > 0 ? ["", ...numerosTaxes] : []),
    "",
    "LIVRAISON",
    ...adresse,
    livraison,
    "",
    ...(livreur
      ? []
      : [`Une question? Écrivez-nous à ${ORGANISME.courriel} en indiquant le numéro de commande.`, conserver]),
    "",
    `${ORGANISME.nom} · ${ORGANISME.ville}`,
    piedDePage,
  ].join("\n");

  // ─── Version HTML ───
  const e = echapperHtml;
  const cellule = "padding:8px 0;border-bottom:1px solid #e5e5e5;";
  const lignesHtml = lignes
    .map(
      (l) => `<tr>
          <td style="${cellule}"><strong>${e(l.nom)}</strong><br><span style="color:#555555;font-size:13px;">${e(l.details)}</span></td>
          <td style="${cellule}text-align:center;">${l.quantite}</td>
          <td style="${cellule}text-align:right;white-space:nowrap;">${e(l.prixUnitaire)}</td>
          <td style="${cellule}text-align:right;white-space:nowrap;">${e(l.montant)}</td>
        </tr>`,
    )
    .join("");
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
<div style="display:none;max-height:0;overflow:hidden;">Commande n° ${commande.numero} · Total ${e(total)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${COULEURS.gris};">
  <tr><td align="center" style="padding:24px 12px;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#ffffff;border-radius:8px;overflow:hidden;">
      <tr><td style="background:${COULEURS.ambre};padding:20px 24px;border-bottom:3px solid ${COULEURS.encre};">
        <h1 style="margin:0;font-size:22px;">${e(ORGANISME.nom)}</h1>
        <p style="margin:4px 0 0;font-size:14px;">${livreur ? "Commande à livrer" : "Reçu de commande"}</p>
      </td></tr>
      <tr><td style="padding:24px;font-size:15px;line-height:1.5;">
        <p style="margin:0 0 12px;">${e(salutation)}</p>
        <p style="margin:0 0 20px;">${e(introduction)}</p>

        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${COULEURS.gris};border-radius:6px;margin-bottom:20px;">
          <tr><td style="padding:12px 16px;">
            <strong style="font-size:17px;">Commande n° ${commande.numero}</strong><br>
            Payée le ${e(datePaiement)} par carte de crédit (Stripe)
          </td></tr>
        </table>

        <h2 style="margin:0 0 8px;font-size:17px;color:${COULEURS.bruleTexte};">Produits</h2>
        <table width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;font-size:14px;">
          <thead><tr>
            <th scope="col" style="text-align:left;padding:6px 0;border-bottom:2px solid ${COULEURS.encre};">Produit</th>
            <th scope="col" style="text-align:center;padding:6px 0;border-bottom:2px solid ${COULEURS.encre};">Qté</th>
            <th scope="col" style="text-align:right;padding:6px 0;border-bottom:2px solid ${COULEURS.encre};">Prix unit.</th>
            <th scope="col" style="text-align:right;padding:6px 0;border-bottom:2px solid ${COULEURS.encre};">Montant</th>
          </tr></thead>
          <tbody>${lignesHtml}</tbody>
        </table>

        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:12px 0 20px;font-size:14px;">
          ${totauxHtml}
          <tr>
            <td style="padding:8px 0 0;border-top:2px solid ${COULEURS.encre};font-size:17px;"><strong>TOTAL</strong></td>
            <td style="padding:8px 0 0;border-top:2px solid ${COULEURS.encre};font-size:17px;text-align:right;white-space:nowrap;"><strong>${e(total)}</strong></td>
          </tr>
        </table>
        ${numerosTaxes.length > 0 ? `<p style="margin:0 0 20px;font-size:13px;color:#555555;">${numerosTaxes.map(e).join("<br>")}</p>` : ""}

        <h2 style="margin:0 0 8px;font-size:17px;color:${COULEURS.bruleTexte};">Livraison</h2>
        <p style="margin:0 0 8px;">${adresse.map(e).join("<br>")}</p>
        <p style="margin:0 0 20px;">${e(livraison)}</p>
${
  livreur
    ? ""
    : `
        <p style="margin:0 0 4px;">Une question? Écrivez-nous à <a href="mailto:${e(ORGANISME.courriel)}" style="color:${COULEURS.bruleTexte};">${e(ORGANISME.courriel)}</a> en indiquant le numéro de commande.</p>
        <p style="margin:0;">${e(conserver)}</p>`
}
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
