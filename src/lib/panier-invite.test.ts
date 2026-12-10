import { describe, expect, it } from "vitest";
import {
  ecrirePanierInvite,
  fusionDejaFaite,
  lireJetonPanier,
  lirePanierInvite,
  MAX_LIGNES_INVITE,
  quantiteApresFusion,
  quantiteInvite,
  remplacerLigne,
} from "@/lib/panier-invite";
import { QUANTITE_MAX_LIGNE } from "@/lib/panier";

describe("lirePanierInvite", () => {
  it("relit ce que ecrirePanierInvite a écrit", () => {
    const lignes = [
      { produitId: "cmiel1", quantite: 2 },
      { produitId: "cmiel2", quantite: 1 },
    ];
    expect(lirePanierInvite(ecrirePanierInvite(lignes))).toEqual(lignes);
  });

  it.each([undefined, "", "pas du json", "{}", '"texte"', "null"])("valeur %j → panier vide", (valeur) => {
    expect(lirePanierInvite(valeur)).toEqual([]);
  });

  it("ignore les lignes invalides ou en double (témoin modifié), plafonne les quantités", () => {
    const valeur = JSON.stringify([
      ["ok", 2],
      ["ok", 5], // double
      ["zero", 0],
      ["trop", QUANTITE_MAX_LIGNE + 1], // ramenée au maximum (revue #161)
      ["decimal", 1.5],
      ["texte", "3"],
      ["a b", 1], // caractères interdits
      [42, 1],
      ["seul"],
      { produitId: "objet", quantite: 1 },
      ["dernier", 1],
    ]);
    expect(lirePanierInvite(valeur)).toEqual([
      { produitId: "ok", quantite: 2 },
      { produitId: "trop", quantite: QUANTITE_MAX_LIGNE },
      { produitId: "dernier", quantite: 1 },
    ]);
  });

  it(`ne garde que ${MAX_LIGNES_INVITE} lignes`, () => {
    const valeur = JSON.stringify(Array.from({ length: MAX_LIGNES_INVITE + 5 }, (_, i) => [`p${i}`, 1]));
    expect(lirePanierInvite(valeur)).toHaveLength(MAX_LIGNES_INVITE);
  });
});

describe("remplacerLigne", () => {
  const lignes = [
    { produitId: "a", quantite: 1 },
    { produitId: "b", quantite: 2 },
  ];

  it("ajoute un nouveau produit à la fin", () => {
    expect(remplacerLigne(lignes, "c", 3)).toEqual([...lignes, { produitId: "c", quantite: 3 }]);
  });

  it("remplace la quantité d'un produit déjà là, sans changer l'ordre", () => {
    expect(remplacerLigne(lignes, "a", 4)).toEqual([
      { produitId: "a", quantite: 4 },
      { produitId: "b", quantite: 2 },
    ]);
  });

  it("0 retire la ligne", () => {
    expect(remplacerLigne(lignes, "a", 0)).toEqual([{ produitId: "b", quantite: 2 }]);
  });

  it("refuse un nouveau produit quand le panier est plein", () => {
    const plein = Array.from({ length: MAX_LIGNES_INVITE }, (_, i) => ({ produitId: `p${i}`, quantite: 1 }));
    expect(remplacerLigne(plein, "nouveau", 1)).toBeNull();
    expect(remplacerLigne(plein, "p0", 2)?.[0]).toEqual({ produitId: "p0", quantite: 2 });
  });

  it("quantiteInvite lit la quantité d'un produit (0 s'il est absent)", () => {
    expect(quantiteInvite(lignes, "b")).toBe(2);
    expect(quantiteInvite(lignes, "z")).toBe(0);
  });
});

describe("quantiteApresFusion", () => {
  const enStock = (quantiteDisponible: number) => ({ statut: "EN_STOCK" as const, quantiteDisponible });

  it("additionne les quantités du compte et du témoin", () => {
    expect(quantiteApresFusion(enStock(10), 2, 3)).toBe(5);
    expect(quantiteApresFusion(enStock(10), 0, 3)).toBe(3);
  });

  it("ne dépasse pas le stock disponible", () => {
    expect(quantiteApresFusion(enStock(4), 2, 3)).toBe(4);
  });

  it("compte les exemplaires réservés par le client (#59)", () => {
    expect(quantiteApresFusion({ statut: "EPUISE", quantiteDisponible: 0 }, 0, 2, 2)).toBe(2);
  });

  it(`ne dépasse pas ${QUANTITE_MAX_LIGNE}`, () => {
    expect(quantiteApresFusion(enStock(500), 90, 20)).toBe(QUANTITE_MAX_LIGNE);
  });

  it("ignore un produit introuvable, en brouillon ou épuisé", () => {
    expect(quantiteApresFusion(null, 0, 2)).toBeNull();
    expect(quantiteApresFusion({ statut: "BROUILLON", quantiteDisponible: 5 }, 0, 2)).toBeNull();
    expect(quantiteApresFusion({ statut: "EPUISE", quantiteDisponible: 0 }, 0, 2)).toBeNull();
  });

  it("ne réduit jamais la quantité déjà dans le compte", () => {
    expect(quantiteApresFusion(enStock(3), 5, 2)).toBeNull();
    expect(quantiteApresFusion(enStock(3), 3, 2)).toBeNull();
  });
});

describe("jeton du panier d'invité (revue #161)", () => {
  const jeton = "3f2b8c1e-9a4d-4b7e-8f21-0c5d6e7f8a9b";

  it("lireJetonPanier : UUID gardé, valeur absente ou modifiée → null", () => {
    expect(lireJetonPanier(jeton)).toBe(jeton);
    for (const valeur of [undefined, "", "pas-un-jeton", `${jeton}x`, jeton.toUpperCase()]) {
      expect(lireJetonPanier(valeur)).toBeNull();
    }
  });

  it("fusionDejaFaite : même jeton → déjà fusionné (2e onglet, 2e requête)", () => {
    expect(fusionDejaFaite(jeton, jeton)).toBe(true);
  });

  it("fusionDejaFaite : autre panier d'invité, première fusion ou témoin sans jeton → fusion", () => {
    expect(fusionDejaFaite("11111111-2222-4333-8444-555555555555", jeton)).toBe(false);
    expect(fusionDejaFaite(null, jeton)).toBe(false);
    expect(fusionDejaFaite(null, null)).toBe(false);
    expect(fusionDejaFaite(jeton, null)).toBe(false);
  });
});
