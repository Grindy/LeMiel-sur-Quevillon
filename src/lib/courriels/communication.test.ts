import { describe, expect, it } from "vitest";
import { genererCommunication } from "./communication";

const destinataire = { prenom: "Jimmy", courriel: "jimmy@exemple.com" };
const url = "https://exemple.com/compte#communications";

describe("genererCommunication (US-18, #98)", () => {
  it("salue l'Ami, garde les paragraphes et donne le lien de désabonnement", () => {
    const { sujet, html, texte } = genererCommunication(
      { sujet: "Miel d'automne", message: "Le miel est prêt.\n\nÀ bientôt!", code: null },
      destinataire,
      url,
    );
    expect(sujet).toBe("Miel d'automne");
    expect(texte).toContain("Bonjour Jimmy,");
    expect(texte).toContain("Le miel est prêt.\n\nÀ bientôt!");
    expect(texte).toContain(url);
    expect(html).toContain("<p style=\"margin:0 0 16px;\">Le miel est prêt.</p>");
    expect(html).toContain(`href="${url}"`);
    expect(texte).toContain("Envoyé à jimmy@exemple.com");
    // Adresse postale de l'expéditeur : exigée par la Loi canadienne anti-pourriel
    expect(texte).toContain("123 rue Quévillon, Lebel-sur-Quévillon (Québec)");
    expect(html).toContain("123 rue Quévillon, Lebel-sur-Quévillon (Québec)");
    expect(texte).not.toContain("code promo");
  });

  it("échappe le HTML du message et du sujet", () => {
    const { html } = genererCommunication(
      { sujet: "<b>Promo</b>", message: "<script>alert(1)</script>\nLigne & suite", code: null },
      destinataire,
      url,
    );
    expect(html).not.toContain("<script>");
    expect(html).toContain("&lt;script&gt;alert(1)&lt;/script&gt;<br>Ligne &amp; suite");
    expect(html).toContain("<title>&lt;b&gt;Promo&lt;/b&gt;</title>");
  });

  it("annonce le code promo avec son rabais et sa date d'expiration", () => {
    const { html, texte } = genererCommunication(
      {
        sujet: "Offre",
        message: "Pour vous.",
        code: { code: "AMIS10", pourcentage: 10, expireLe: new Date("2026-12-31T12:00:00Z") },
      },
      destinataire,
      url,
    );
    expect(texte).toContain("Votre code promo : AMIS10");
    expect(texte).toContain("10 % de rabais");
    expect(texte).toContain("31 décembre 2026");
    expect(html).toContain("AMIS10");
  });
});
