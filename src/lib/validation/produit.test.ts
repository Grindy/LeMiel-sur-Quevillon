import { describe, expect, it } from "vitest";
import { dollarsEnCents, TAILLE_MAX_IMAGE, validerImage, validerProduit, type ModeProduit } from "@/lib/validation/produit";

const maintenant = new Date("2026-12-05T12:00:00-05:00");

// Formulaire « Créer un produit » rempli (cases cochées = « on »)
const produit = {
  nom: "Miel brut",
  description: "Récolté au cœur de nos forêts nordiques.",
  format: "500 g",
  prixUnitaire: "13.00",
  quantiteDisponible: "98",
  saison: "ETE",
  annee: "2026",
  appliquerTaxes: "on",
  publier: "on",
};

const valider = (donnees: Record<string, unknown>, mode: ModeProduit = "creation") =>
  validerProduit(donnees, mode, maintenant);

const erreurs = (donnees: Record<string, unknown>, mode: ModeProduit = "creation") => {
  const resultat = valider(donnees, mode);
  if (resultat.succes) throw new Error("Le produit aurait dû être refusé");
  return resultat.erreurs;
};

describe("dollarsEnCents", () => {
  it.each([
    ["13", 1300],
    ["13.5", 1350],
    ["13,50", 1350],
    ["0.07", 7],
    [" 7,5 ", 750],
    ["0", 0],
  ])("« %s » → %i cents", (valeur, cents) => {
    expect(dollarsEnCents(valeur)).toBe(cents);
  });

  it.each(["13.505", "-5", "13 $", "treize", "1.2.3", ""])("« %s » est refusé", (valeur) => {
    expect(dollarsEnCents(valeur)).toBeNull();
  });
});

describe("validerProduit — création (US-08)", () => {
  it("produit complet → valeurs prêtes à enregistrer", () => {
    expect(valider(produit)).toEqual({
      succes: true,
      produit: {
        nom: "Miel brut",
        description: "Récolté au cœur de nos forêts nordiques.",
        format: "500 g",
        prixEnCents: 1300,
        quantiteDisponible: 98,
        saison: "ETE",
        annee: 2026,
        statutTaxe: "TAXABLE",
        publier: true,
      },
    });
  });

  it.each([
    ["nom", "Le nom est requis."],
    ["description", "La description est requise."],
    ["format", "Le format est requis."],
  ])("%s vide → message sur le champ", (champ, message) => {
    expect(erreurs({ ...produit, [champ]: "   " })[champ]).toEqual([message]);
  });

  it.each(["0", "-1"])("quantité « %s » → refusée en création", (quantiteDisponible) => {
    expect(erreurs({ ...produit, quantiteDisponible }).quantiteDisponible).toBeDefined();
  });

  it.each([
    ["quantiteDisponible", "1000000", "3000000000", "La quantité disponible ne doit pas dépasser 1 000 000."],
    ["prixUnitaire", "100000", "100000.01", "Le prix unitaire ne doit pas dépasser 100 000 $."],
  ])("%s : maximum %s accepté, %s refusé sous le champ", (champ, permis, trop, message) => {
    expect(valider({ ...produit, [champ]: permis }).succes).toBe(true);
    expect(erreurs({ ...produit, [champ]: trop })[champ]).toEqual([message]);
  });

  it("quantité non entière → refusée", () => {
    expect(erreurs({ ...produit, quantiteDisponible: "2.5" }).quantiteDisponible).toEqual([
      "La quantité disponible doit être un nombre entier.",
    ]);
  });

  it("case « Appliquer les taxes? » cochée → TAXABLE; décochée (absente) → NON_TAXABLE (US-09)", () => {
    const coche = valider(produit);
    expect(coche.succes && coche.produit.statutTaxe).toBe("TAXABLE");

    const { appliquerTaxes, ...decoche } = produit;
    void appliquerTaxes;
    const resultat = valider(decoche);
    expect(resultat.succes && resultat.produit.statutTaxe).toBe("NON_TAXABLE");
  });

  it("case « Publier immédiatement » décochée → publier: false (brouillon)", () => {
    const { publier, ...brouillon } = produit;
    void publier;
    const resultat = valider(brouillon);
    expect(resultat.succes && resultat.produit.publier).toBe(false);
  });
});

describe("validerProduit — prix", () => {
  it("prix avec virgule → cents", () => {
    const resultat = valider({ ...produit, prixUnitaire: "7,50" });
    expect(resultat.succes && resultat.produit.prixEnCents).toBe(750);
  });

  it.each(["0", "0,00", "-3", "13.999", "abc"])("prix « %s » → refusé", (prixUnitaire) => {
    expect(erreurs({ ...produit, prixUnitaire }).prixUnitaire).toBeDefined();
  });

  it("prix vide → requis", () => {
    expect(erreurs({ ...produit, prixUnitaire: "" }).prixUnitaire).toEqual(["Le prix unitaire est requis."]);
  });
});

describe("validerProduit — saison et année", () => {
  it.each(["PRINTEMPS", "ETE", "AUTOMNE", "HIVER"])("saison %s acceptée", (saison) => {
    expect(valider({ ...produit, saison }).succes).toBe(true);
  });

  it("saison inconnue → refusée", () => {
    expect(erreurs({ ...produit, saison: "MOUSSON" }).saison).toEqual(["La saison est invalide."]);
  });

  it.each(["2020", "2025", "2026"])("année %s acceptée", (annee) => {
    expect(valider({ ...produit, annee }).succes).toBe(true);
  });

  it.each(["2019", "2027"])("année %s refusée (2020 à l'année en cours)", (annee) => {
    expect(erreurs({ ...produit, annee }).annee).toEqual(["L'année doit être entre 2020 et 2026."]);
  });
});

describe("validerProduit — longueurs maximales", () => {
  it.each([
    ["nom", 80],
    ["format", 30],
    ["description", 2000],
  ])("%s de plus de %i caractères → refusé", (champ, max) => {
    expect(valider({ ...produit, [champ]: "x".repeat(max) }).succes).toBe(true);
    expect(erreurs({ ...produit, [champ]: "x".repeat(max + 1) })[champ]).toBeDefined();
  });
});

describe("validerProduit — modification", () => {
  it("quantité 0 permise (stock épuisé)", () => {
    const resultat = valider({ ...produit, quantiteDisponible: "0", produitId: "cm0produit" }, "modification");
    expect(resultat.succes && resultat.produit.quantiteDisponible).toBe(0);
  });

  it("quantité négative → refusée", () => {
    expect(
      erreurs({ ...produit, quantiteDisponible: "-1", produitId: "cm0produit" }, "modification").quantiteDisponible,
    ).toBeDefined();
  });

  it("produitId requis", () => {
    expect(erreurs(produit, "modification").produitId).toEqual(["Le produit à modifier est introuvable."]);
  });
});

describe("validerProduit — formulaire", () => {
  it("formulaire vide → une erreur par champ requis", () => {
    expect(Object.keys(erreurs({})).sort()).toEqual(
      ["annee", "description", "format", "nom", "prixUnitaire", "quantiteDisponible", "saison"].sort(),
    );
  });

  it("accepte un FormData et ignore le fichier image (#45)", () => {
    const formData = new FormData();
    for (const [cle, valeur] of Object.entries(produit)) formData.append(cle, valeur);
    formData.append("image", new File(["x"], "miel.jpg", { type: "image/jpeg" }));
    const resultat = validerProduit(formData, "creation", maintenant);
    expect(resultat.succes).toBe(true);
    expect(resultat.succes && "image" in resultat.produit).toBe(false);
  });
});

describe("validerImage (#45)", () => {
  const fichier = (taille: number, type: string) => new File([new Uint8Array(taille)], "miel.jpg", { type });

  it.each([null, undefined, "texte"])("aucun fichier (%s) → pas d'image", (valeur) => {
    expect(validerImage(valeur)).toEqual({ succes: true, image: null });
  });

  it("fichier vide (champ laissé vide) → pas d'image", () => {
    expect(validerImage(fichier(0, ""))).toEqual({ succes: true, image: null });
  });

  it.each(["image/jpeg", "image/png", "image/webp"])("%s accepté", (type) => {
    const image = fichier(1000, type);
    expect(validerImage(image)).toEqual({ succes: true, image });
  });

  it.each(["image/gif", "image/svg+xml", "application/pdf"])("%s refusé", (type) => {
    expect(validerImage(fichier(1000, type)).succes).toBe(false);
  });

  it("plus de 4 Mo → refusé; 4 Mo exactement → accepté", () => {
    expect(validerImage(fichier(TAILLE_MAX_IMAGE, "image/jpeg")).succes).toBe(true);
    expect(validerImage(fichier(TAILLE_MAX_IMAGE + 1, "image/jpeg"))).toEqual({
      succes: false,
      erreur: "La photo ne doit pas dépasser 4 Mo.",
    });
  });

  it("laisse de la marge sous la limite de requête de Vercel (revue #155)", () => {
    // Vercel refuse les requêtes de plus de 4,5 Mo (photo + autres champs + en-têtes multipart),
    // avant que l'action puisse répondre. Marge de 256 Kio pour les autres champs (description de
    // 2000 caractères, jusqu'à 4 octets chacun, etc.). Monter TAILLE_MAX_IMAGE au-delà fait échouer
    // ce test au lieu d'un envoi refusé en production.
    const LIMITE_REQUETE_VERCEL = 4_500_000;
    const MARGE_AUTRES_CHAMPS = 256 * 1024;
    expect(TAILLE_MAX_IMAGE + MARGE_AUTRES_CHAMPS).toBeLessThanOrEqual(LIMITE_REQUETE_VERCEL);
  });
});
