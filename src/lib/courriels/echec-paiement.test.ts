import { describe, expect, it } from "vitest";
import { genererAvisEchecPaiement, type FactureRefusee } from "@/lib/courriels/echec-paiement";

const facture: FactureRefusee = {
  totalEnCents: 345,
  graceJusquA: new Date("2027-01-17T15:00:00-05:00"),
  urlFacture: "https://invoice.stripe.com/i/acct_1/test_abc",
};
const client = { prenom: "Jimmy", courriel: "jimmy@exemple.com" };

describe("genererAvisEchecPaiement (US-13, #83)", () => {
  const avis = genererAvisEchecPaiement(facture, client);

  it("sujet", () => {
    expect(avis.sujet).toBe("Paiement refusé — Abonnement Amis du Rûcher — LeMiel-sur-Quévillon");
  });

  it.each(["html", "texte"] as const)("version %s : montant, fin de la grâce, marche à suivre et facture", (version) => {
    const contenu = avis[version];
    expect(contenu).toContain("Bonjour Jimmy,");
    expect(contenu).toContain("3,45 $ CAD");
    expect(contenu).toContain("17 janvier 2027");
    expect(contenu).toContain("Gérer mon abonnement");
    expect(contenu).toContain("https://invoice.stripe.com/i/acct_1/test_abc");
    expect(contenu).toContain("votre abonnement sera annulé");
  });

  it("sans date de grâce ni facture : 7 jours, pas de lien", () => {
    const sansDate = genererAvisEchecPaiement({ ...facture, graceJusquA: null, urlFacture: null }, client);
    expect(sansDate.texte).toContain("pendant 7 jours");
    expect(sansDate.texte).not.toContain("invoice.stripe.com");
    expect(sansDate.html).not.toContain("payer la facture");
  });

  it("échappe le prénom dans le HTML", () => {
    const html = genererAvisEchecPaiement(facture, { ...client, prenom: "<b>Jo</b>" }).html;
    expect(html).toContain("&lt;b&gt;Jo&lt;/b&gt;");
    expect(html).not.toContain("<b>Jo</b>");
  });
});
