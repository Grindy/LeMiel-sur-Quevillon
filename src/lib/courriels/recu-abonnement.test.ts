import { describe, expect, it } from "vitest";
import { genererRecuAbonnement, type FactureAbonnementRecu } from "@/lib/courriels/recu-abonnement";

// Au-dessus du seuil de RM-17 : 3,00 $ + TPS 0,15 $ + TVQ 0,30 $ = 3,45 $
const facture: FactureAbonnementRecu = {
  numeroFacture: "1A2B3C4D-0001",
  payeeLe: new Date("2026-12-10T15:02:00-05:00"),
  sousTotalEnCents: 300,
  taxesEnCents: 45,
  totalEnCents: 345,
  finPeriode: new Date("2027-01-10T15:02:00-05:00"),
  urlFacture: "https://invoice.stripe.com/i/acct_1/test_abc",
};
const client = { prenom: "Jimmy", courriel: "jimmy@exemple.com" };

describe("genererRecuAbonnement — premier paiement (#79)", () => {
  const recu = genererRecuAbonnement(facture, client, { bienvenue: true });

  it("sujet de bienvenue", () => {
    expect(recu.sujet).toBe("Bienvenue parmi les Amis du Rûcher — Votre reçu — LeMiel-sur-Quévillon");
  });

  it.each(["html", "texte"] as const)("version %s : facture, montants, renouvellement et lien", (version) => {
    const contenu = recu[version];
    expect(contenu).toContain("Bonjour Jimmy,");
    expect(contenu).toContain("Facture n° 1A2B3C4D-0001");
    expect(contenu).toContain("3,00 $");
    expect(contenu).toContain("TPS et TVQ");
    expect(contenu).toContain("0,45 $");
    expect(contenu).toContain("3,45 $ CAD");
    expect(contenu).toContain("10 janvier 2027");
    expect(contenu).toContain("https://invoice.stripe.com/i/acct_1/test_abc");
    expect(contenu).toContain("Pour changer votre carte ou annuler, écrivez-nous");
  });

  it("sous le seuil de RM-17 : aucune ligne de taxes", () => {
    const sansTaxes = genererRecuAbonnement({ ...facture, taxesEnCents: 0, totalEnCents: 300 }, client, { bienvenue: true });
    expect(sansTaxes.texte).not.toContain("TPS et TVQ");
    expect(sansTaxes.texte).toContain("TOTAL : 3,00 $ CAD");
  });

  it("sans numéro ni lien de facture", () => {
    const minimal = genererRecuAbonnement({ ...facture, numeroFacture: null, urlFacture: null }, client, { bienvenue: true });
    expect(minimal.texte).toContain("Abonnement Amis du Rûcher");
    expect(minimal.html).not.toContain("Voir ou télécharger votre facture");
  });

  it("prénom échappé dans le HTML", () => {
    const html = genererRecuAbonnement(facture, { ...client, prenom: "<b>Jim</b>" }, { bienvenue: true }).html;
    expect(html).toContain("&lt;b&gt;Jim&lt;/b&gt;");
    expect(html).not.toContain("<b>Jim</b>");
  });
});

describe("genererRecuAbonnement — renouvellement (#79)", () => {
  const recu = genererRecuAbonnement(facture, client, { bienvenue: false });

  it("sujet de reçu, sans bienvenue", () => {
    expect(recu.sujet).toBe("Votre reçu — Abonnement Amis du Rûcher — LeMiel-sur-Quévillon");
    expect(recu.html).not.toContain("Bienvenue");
    expect(recu.texte).toContain("a été renouvelé");
  });

  it.each(["html", "texte"] as const)("version %s : mêmes montants et prochain renouvellement", (version) => {
    const contenu = recu[version];
    expect(contenu).toContain("Facture n° 1A2B3C4D-0001");
    expect(contenu).toContain("3,45 $ CAD");
    expect(contenu).toContain("Prochain renouvellement automatique : le 10 janvier 2027");
  });
});
