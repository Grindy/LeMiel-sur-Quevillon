import { describe, expect, it } from "vitest";
import { MESSAGE_QUANTITE_INVALIDE, QUANTITE_MAX_LIGNE } from "@/lib/panier";
import { champsFormulaire, entierEnTexte, erreursParChamp } from "./commun";
import { MESSAGE_CHAMP_EN_TROP, schemaAjoutPanier, schemaChangementQuantite } from "./panier";
import { lireRetourAbonnement } from "./parametres";

const PRODUIT = "cmj4n8k2p0000abcdxyz12345"; // identifiant au format cuid

function formulaire(champs: Record<string, string>): FormData {
  const donnees = new FormData();
  for (const [nom, valeur] of Object.entries(champs)) donnees.append(nom, valeur);
  return donnees;
}

describe("entierEnTexte", () => {
  const schema = entierEnTexte(1, 100, "Entier de 1 à 100.");

  it("accepte un entier écrit en chiffres, bornes comprises", () => {
    expect(schema.parse("1")).toBe(1);
    expect(schema.parse("100")).toBe(100);
    expect(schema.parse("007")).toBe(7);
  });

  it("accepte une partie décimale nulle, que <input type=number> envoie telle quelle", () => {
    expect(schema.parse("10.0")).toBe(10);
    expect(schema.safeParse("100.5").success).toBe(false);
    expect(schema.safeParse("10.").success).toBe(false);
  });

  it.each(["0", "101", "-1", "1.5", "1e2", "0x10", "", " 5", "5 ", "abc", "1234567890"])("refuse « %s »", (valeur) => {
    const resultat = schema.safeParse(valeur);
    expect(resultat.success).toBe(false);
    expect(resultat.error?.issues[0].message).toBe("Entier de 1 à 100.");
  });

  it("refuse une valeur qui n'est pas du texte (ex. un fichier)", () => {
    expect(schema.safeParse(5).success).toBe(false);
    expect(schema.safeParse(undefined).success).toBe(false);
  });
});

describe("champsFormulaire", () => {
  it("retire les champs cachés de React et garde la première valeur d'un champ répété", () => {
    const donnees = formulaire({ $ACTION_ID_abc: "", produitId: PRODUIT });
    donnees.append("produitId", "autre");
    expect(champsFormulaire(donnees)).toEqual({ produitId: PRODUIT });
  });
});

describe("schemaAjoutPanier (z.strictObject)", () => {
  it("accepte produitId et quantite", () => {
    const resultat = schemaAjoutPanier.safeParse(champsFormulaire(formulaire({ produitId: PRODUIT, quantite: "3" })));
    expect(resultat.success && resultat.data).toEqual({ produitId: PRODUIT, quantite: 3 });
  });

  it("refuse un champ price ajouté au formulaire", () => {
    const resultat = schemaAjoutPanier.safeParse(
      champsFormulaire(formulaire({ produitId: PRODUIT, quantite: "1", price: "0.01" })),
    );
    expect(resultat.success).toBe(false);
    expect(erreursParChamp(resultat.error!)).toEqual({ formulaire: [MESSAGE_CHAMP_EN_TROP] });
  });

  it.each(["constructor", "toString", "__proto__"])("refuse un champ en trop nommé « %s »", (nom) => {
    const donnees = formulaire({ produitId: PRODUIT, quantite: "1" });
    donnees.append(nom, "x");
    expect(schemaAjoutPanier.safeParse(champsFormulaire(donnees)).success).toBe(false);
  });

  it("valeurs limites de la quantité", () => {
    const essai = (quantite: string) => schemaAjoutPanier.safeParse({ produitId: PRODUIT, quantite }).success;
    expect(essai("1")).toBe(true);
    expect(essai(String(QUANTITE_MAX_LIGNE))).toBe(true);
    expect(essai("0")).toBe(false);
    expect(essai(String(QUANTITE_MAX_LIGNE + 1))).toBe(false);
  });

  it("met l'erreur sous le bon champ", () => {
    const resultat = schemaAjoutPanier.safeParse({ produitId: "pas-un-id", quantite: "abc" });
    expect(resultat.success).toBe(false);
    const erreurs = erreursParChamp(resultat.error!);
    expect(erreurs.quantite).toEqual([MESSAGE_QUANTITE_INVALIDE]);
    expect(erreurs.produitId).toHaveLength(1);
  });
});

describe("schemaChangementQuantite", () => {
  it("accepte 0 (retirer) jusqu'au maximum", () => {
    expect(schemaChangementQuantite.safeParse({ produitId: PRODUIT, quantite: 0 }).success).toBe(true);
    expect(schemaChangementQuantite.safeParse({ produitId: PRODUIT, quantite: QUANTITE_MAX_LIGNE }).success).toBe(true);
  });

  it.each([-1, 1.5, QUANTITE_MAX_LIGNE + 1, Number.NaN, "3"])("refuse %s", (quantite) => {
    expect(schemaChangementQuantite.safeParse({ produitId: PRODUIT, quantite }).success).toBe(false);
  });
});

describe("lireRetourAbonnement", () => {
  it("lit le retour et ignore une valeur inconnue", () => {
    expect(lireRetourAbonnement({ abonnement: "succes", session_id: "cs_live_Z9" })).toEqual({
      abonnement: "succes",
      session_id: "cs_live_Z9",
    });
    expect(lireRetourAbonnement({ abonnement: "SUCCES", session_id: "cs_test_" })).toEqual({
      abonnement: undefined,
      session_id: undefined,
    });
  });
});
