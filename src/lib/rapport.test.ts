import { describe, expect, it } from "vitest";
import { construireRapport, etatSeuil, validerAnneeRapport, type LigneVendue } from "@/lib/rapport";

describe("validerAnneeRapport (US-16)", () => {
  it("accepte l'année courante et une année passée à partir de 2026", () => {
    expect(validerAnneeRapport("2026", 2026)).toEqual({ ok: true, annee: 2026 });
    expect(validerAnneeRapport(" 2026 ", 2028)).toEqual({ ok: true, annee: 2026 });
  });

  it("refuse une année future", () => {
    expect(validerAnneeRapport("2027", 2026)).toEqual({
      ok: false,
      message: "Saisissez une année présente ou passée valide.",
    });
  });

  it("refuse une année antérieure à la mise en ligne, avec le message du cahier", () => {
    expect(validerAnneeRapport("2022", 2026)).toEqual({
      ok: false,
      message: "Choisissez une année à partir de 2026",
    });
  });

  it("refuse une saisie qui n'est pas une année", () => {
    for (const valeur of [undefined, "", "abc", "26", "2026.5", "-2026"]) {
      expect(validerAnneeRapport(valeur, 2026).ok).toBe(false);
    }
  });
});

const ligne = (modifs: Partial<LigneVendue>): LigneVendue => ({
  produitId: "miel-500",
  nomProduit: "Miel brut",
  formatProduit: "500 g",
  quantite: 1,
  prixUnitaireEnCents: 1200,
  rabaisEnCents: 0,
  tpsEnCents: 0,
  tvqEnCents: 0,
  ...modifs,
});

describe("construireRapport (US-16)", () => {
  it("rapport vide sans vente", () => {
    expect(construireRapport([])).toEqual({
      lignes: [],
      totaux: { quantite: 0, brutEnCents: 0, rabaisEnCents: 0, tpsEnCents: 0, tvqEnCents: 0 },
    });
  });

  it("additionne les lignes d'un même produit : quantité, total brut et taxes perçues", () => {
    const { lignes } = construireRapport([
      ligne({ quantite: 2, tpsEnCents: 120, tvqEnCents: 239 }),
      ligne({ quantite: 3, tpsEnCents: 180, tvqEnCents: 359 }),
    ]);
    expect(lignes).toHaveLength(1);
    expect(lignes[0]).toMatchObject({
      quantite: 5,
      prixUnitaireEnCents: 1200,
      brutEnCents: 6000,
      tpsEnCents: 300,
      tvqEnCents: 598,
    });
  });

  it("sépare les prix différents d'un même produit (prix modifié pendant l'année)", () => {
    const { lignes } = construireRapport([
      ligne({ quantite: 1, prixUnitaireEnCents: 1200 }),
      ligne({ quantite: 2, prixUnitaireEnCents: 1300 }),
    ]);
    expect(lignes.map((l) => [l.prixUnitaireEnCents, l.quantite, l.brutEnCents])).toEqual([
      [1200, 1, 1200],
      [1300, 2, 2600],
    ]);
  });

  it("sépare les noms différents d'un même produit (produit renommé pendant l'année)", () => {
    const { lignes } = construireRapport([
      ligne({ quantite: 1, nomProduit: "Miel brut" }),
      ligne({ quantite: 2, nomProduit: "Miel cru" }),
      ligne({ quantite: 3, nomProduit: "Miel brut" }),
    ]);
    expect(lignes.map((l) => [l.nomProduit, l.quantite])).toEqual([
      ["Miel brut", 4],
      ["Miel cru", 2],
    ]);
  });

  it("trie par nom puis format, et la ligne des totaux est la somme des lignes", () => {
    const rapport = construireRapport([
      ligne({ produitId: "miel-1kg", formatProduit: "1 kg", prixUnitaireEnCents: 2000, quantite: 1 }),
      ligne({ produitId: "bonbons", nomProduit: "Bonbons au miel", formatProduit: "20 mcx", prixUnitaireEnCents: 800, quantite: 4, tpsEnCents: 160, tvqEnCents: 319 }),
      ligne({ quantite: 2, rabaisEnCents: 240 }),
    ]);
    expect(rapport.lignes.map((l) => `${l.nomProduit} ${l.formatProduit}`)).toEqual([
      "Bonbons au miel 20 mcx",
      "Miel brut 1 kg",
      "Miel brut 500 g",
    ]);
    expect(rapport.totaux).toEqual({
      quantite: 7,
      brutEnCents: 3200 + 2000 + 2400,
      rabaisEnCents: 240,
      tpsEnCents: 160,
      tvqEnCents: 319,
    });
  });
});

describe("etatSeuil (RM-17, #111)", () => {
  it("sous le seuil : montant qui reste avant les taxes", () => {
    expect(etatSeuil(1_000_000, 3_000_000)).toEqual({
      ventesEnCents: 1_000_000,
      seuilEnCents: 3_000_000,
      depasse: false,
      resteEnCents: 2_000_000,
    });
  });

  it("exactement au seuil : pas encore dépassé (30 000,00 $ → pas de taxes)", () => {
    expect(etatSeuil(3_000_000, 3_000_000)).toMatchObject({ depasse: false, resteEnCents: 0 });
  });

  it("au-dessus du seuil : dépassé, plus rien ne reste", () => {
    expect(etatSeuil(3_000_001, 3_000_000)).toMatchObject({ depasse: true, resteEnCents: 0 });
  });
});
