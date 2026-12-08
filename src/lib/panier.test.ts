import { describe, expect, it } from "vitest";
import {
  lireQuantite,
  MESSAGE_PRODUIT_INDISPONIBLE,
  MESSAGE_STOCK_DEPASSE,
  QUANTITE_MAX_LIGNE,
  verifierQuantitePanier,
} from "@/lib/panier";

describe("lireQuantite", () => {
  it.each([
    ["1", 1, 1],
    ["5", 1, 5],
    [3, 1, 3],
    [String(QUANTITE_MAX_LIGNE), 1, QUANTITE_MAX_LIGNE],
    ["0", 0, 0],
    [0, 0, 0],
  ])("%s (min %i) → %i", (valeur, min, attendu) => {
    expect(lireQuantite(valeur, min as 0 | 1)).toBe(attendu);
  });

  it.each([
    ["0", 1],
    [-1, 0],
    ["1.5", 1],
    ["abc", 1],
    ["", 1],
    [null, 1],
    [undefined, 0],
    [String(QUANTITE_MAX_LIGNE + 1), 1],
    [Number.NaN, 0],
  ])("%s (min %i) → refusé", (valeur, min) => {
    expect(lireQuantite(valeur, min as 0 | 1)).toBeNull();
  });
});

describe("verifierQuantitePanier (RM-11, #54)", () => {
  const enStock = (quantiteDisponible: number) => ({ statut: "EN_STOCK" as const, quantiteDisponible });

  it("quantité égale au stock → acceptée", () => {
    expect(verifierQuantitePanier(enStock(5), 5)).toEqual({ succes: true, quantite: 5 });
  });

  it("quantité sous le stock → acceptée", () => {
    expect(verifierQuantitePanier(enStock(5), 4)).toEqual({ succes: true, quantite: 4 });
  });

  it("stock + 1 → refusée", () => {
    expect(verifierQuantitePanier(enStock(5), 6)).toEqual({ succes: false, message: MESSAGE_STOCK_DEPASSE });
  });

  it.each([
    ["introuvable", null],
    ["brouillon", { statut: "BROUILLON" as const, quantiteDisponible: 10 }],
    ["épuisé", { statut: "EPUISE" as const, quantiteDisponible: 0 }],
    ["EN_STOCK sans stock", enStock(0)],
  ])("produit %s → refusé", (_cas, produit) => {
    expect(verifierQuantitePanier(produit, 1)).toEqual({ succes: false, message: MESSAGE_PRODUIT_INDISPONIBLE });
  });
});
