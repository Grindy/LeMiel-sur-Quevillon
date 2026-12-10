import { describe, expect, it } from "vitest";
import { echapperHtml, genererRecu, type CommandeRecu } from "@/lib/courriels/recu";

// Commande de la maquette (popup de confirmation) : 60,00 $ + TPS 0,40 $ + TVQ 0,80 $ = 61,20 $
const commande: CommandeRecu = {
  numero: 12,
  livraisonNom: "Mammy McBee",
  livraisonTelephone: "819-555-0123",
  livraisonLigne1: "15 rue des Pommiers",
  livraisonLigne2: null,
  livraisonVille: "Lebel-sur-Quévillon",
  livraisonCodePostal: "J0Y 1X0",
  sousTotalEnCents: 6000,
  rabaisEnCents: 0,
  tpsEnCents: 40,
  tvqEnCents: 80,
  totalEnCents: 6120,
  creeLe: new Date("2026-12-02T14:55:00-05:00"),
  payeeLe: new Date("2026-12-02T15:02:00-05:00"),
  lignes: [
    { nomProduit: "Miel brut", formatProduit: "500 g", saison: "ETE", annee: 2026, quantite: 1, prixUnitaireEnCents: 1200 },
    { nomProduit: "Miel brut", formatProduit: "1 kg", saison: "AUTOMNE", annee: 2026, quantite: 2, prixUnitaireEnCents: 2000 },
    { nomProduit: "Bonbons au miel", formatProduit: "20 mcx", saison: "ETE", annee: 2026, quantite: 1, prixUnitaireEnCents: 800 },
  ],
};
const client = { prenom: "Lynda", courriel: "lynda@exemple.com" };

describe("genererRecu — contenu (US-04)", () => {
  const recu = genererRecu(commande, client);

  it("sujet avec le numéro de commande", () => {
    expect(recu.sujet).toBe("Votre reçu — Commande n° 12 — LeMiel-sur-Quévillon");
  });

  it.each(["html", "texte"] as const)("version %s : numéro, produits, taxes, total et adresse", (version) => {
    const contenu = recu[version];
    expect(contenu).toContain("Commande n° 12");
    expect(contenu).toContain("Bonbons au miel");
    expect(contenu).toContain("1 kg · Automne 2026");
    expect(contenu).toContain("40,00 $"); // 2 × 20,00 $
    expect(contenu).toContain("TPS (5 %)");
    expect(contenu).toContain("0,40 $");
    expect(contenu).toContain("TVQ (9,975 %)");
    expect(contenu).toContain("0,80 $");
    expect(contenu).toContain("61,20 $ CAD");
    expect(contenu).toContain("Mammy McBee");
    expect(contenu).toContain("15 rue des Pommiers");
    expect(contenu).toContain("Lebel-sur-Quévillon (Québec) J0Y 1X0");
    expect(contenu).toContain("deux jours ouvrables");
    expect(contenu).toContain("lemielsurquevillon@mail.com");
  });

  it("date de paiement à l'heure du Québec et moyen de paiement", () => {
    expect(recu.texte).toMatch(/Payée le 2 décembre 2026 .*15 h 02.* par carte de crédit \(Stripe\)/);
  });

  it("version texte : une ligne par produit avec quantité, prix unitaire et montant", () => {
    expect(recu.texte).toContain("- Miel brut (1 kg · Automne 2026) : 2 × 20,00 $ = 40,00 $");
  });

  it("HTML accessible : langue française et en-têtes de colonnes", () => {
    expect(recu.html).toContain('<html lang="fr">');
    expect(recu.html).toContain('<th scope="col"');
  });
});

describe("genererRecu — éléments conditionnels", () => {
  it("téléphone de livraison affiché seulement s'il est présent", () => {
    expect(genererRecu(commande, client).texte).toContain("Tél. : 819-555-0123");
    const sansTelephone = genererRecu({ ...commande, livraisonTelephone: null }, client);
    expect(sansTelephone.texte).not.toContain("Tél.");
    expect(sansTelephone.html).not.toContain("Tél.");
  });

  it("deuxième ligne d'adresse affichée si présente", () => {
    expect(genererRecu({ ...commande, livraisonLigne2: "App. 3" }, client).texte).toContain("App. 3");
  });

  it("rabais affiché seulement s'il y en a un, avec le code", () => {
    expect(genererRecu(commande, client).texte).not.toContain("Rabais");
    const avecRabais = genererRecu({ ...commande, rabaisEnCents: 300 }, client, { codePromo: "AMIS10" });
    expect(avecRabais.texte).toContain("Rabais (code AMIS10) : −3,00 $");
  });

  it("numéros de taxes affichés seulement s'ils sont fournis", () => {
    expect(genererRecu(commande, client).texte).not.toContain("No TPS");
    const avecNumeros = genererRecu(commande, client, { numeroTps: "123456789 RT0001", numeroTvq: "1234567890 TQ0001" });
    expect(avecNumeros.texte).toContain("No TPS : 123456789 RT0001");
    expect(avecNumeros.html).toContain("No TVQ : 1234567890 TQ0001");
  });

  it("taxes à 0,00 $ toujours affichées (produits non taxables ou sous le seuil)", () => {
    const sansTaxes = genererRecu({ ...commande, tpsEnCents: 0, tvqEnCents: 0, totalEnCents: 6000 }, client);
    expect(sansTaxes.texte).toContain("TPS (5 %) : 0,00 $");
    expect(sansTaxes.texte).toContain("TVQ (9,975 %) : 0,00 $");
  });
});

describe("genererRecu — sécurité", () => {
  it("échappe les textes saisis par les clients dans le HTML", () => {
    const recu = genererRecu(
      { ...commande, livraisonNom: '<script>alert("x")</script>', livraisonLigne1: "15 rue O'Neil & fils" },
      { prenom: "<b>Lynda</b>", courriel: "lynda@exemple.com" },
    );
    expect(recu.html).not.toContain("<script>");
    expect(recu.html).not.toContain("<b>Lynda</b>");
    expect(recu.html).toContain("&lt;script&gt;");
    expect(recu.html).toContain("O&#39;Neil &amp; fils");
  });

  it("echapperHtml", () => {
    expect(echapperHtml(`<a href="x">'&'</a>`)).toBe("&lt;a href=&quot;x&quot;&gt;&#39;&amp;&#39;&lt;/a&gt;");
  });
});

describe("genererRecu — copie au bénévole livreur (US-07, #73)", () => {
  const copie = genererRecu(commande, client, { pourLivreur: true });

  it("sujet pour la livraison, avec le numéro et le destinataire", () => {
    expect(copie.sujet).toBe("Commande n° 12 à livrer — Mammy McBee");
  });

  it.each(["html", "texte"] as const)("version %s : même détail et même adresse que le reçu, avec le téléphone", (version) => {
    const contenu = copie[version];
    expect(contenu).toContain("Commande n° 12");
    expect(contenu).toContain("Bonbons au miel");
    expect(contenu).toContain("15 rue des Pommiers");
    expect(contenu).toContain("819-555-0123");
    expect(contenu).toContain("deux jours ouvrables");
    expect(contenu).not.toContain("Bonjour Lynda"); // le bénévole n'est pas le client
    expect(contenu).not.toContain("Conservez ce reçu");
  });

  it("sans téléphone : le courriel du client est ajouté pour le joindre", () => {
    const sansTelephone = genererRecu({ ...commande, livraisonTelephone: null }, client, { pourLivreur: true });
    expect(sansTelephone.texte).toContain("Courriel du client : lynda@exemple.com");
    expect(sansTelephone.html).toContain("Courriel du client : lynda@exemple.com");
  });

  it("avec téléphone : pas de ligne « Courriel du client » (le téléphone suffit)", () => {
    expect(copie.texte).not.toContain("Courriel du client");
  });

  it("le reçu du client ne contient jamais la ligne du livreur", () => {
    const recuClient = genererRecu({ ...commande, livraisonTelephone: null }, client);
    expect(recuClient.texte).not.toContain("Courriel du client");
  });
});
