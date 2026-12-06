import { describe, expect, it } from "vitest";
import {
  anneeCivile,
  arrondirFraction,
  bornesAnneeCivile,
  calculerLigne,
  calculerTotaux,
  doitPercevoirTaxes,
  lireSeuilTaxes,
  SEUIL_TAXES_PAR_DEFAUT_EN_CENTS,
  type LigneACalculer,
} from "@/lib/taxes";

// Exemples du cahier des charges (section 3.3 et maquette du panier, 11.3)
const bonbons: LigneACalculer = { prixUnitaireEnCents: 800, quantite: 1, statutTaxe: "TAXABLE" };
const potDeMiel1kg: LigneACalculer = { prixUnitaireEnCents: 2000, quantite: 1, statutTaxe: "NON_TAXABLE" };

describe("calculerLigne — exemples du cahier (US-03)", () => {
  it("8,00 $ taxable → TPS 0,40 $, TVQ 0,80 $, total 9,20 $", () => {
    expect(calculerLigne(bonbons)).toEqual({
      montantEnCents: 800,
      rabaisEnCents: 0,
      tpsEnCents: 40,
      tvqEnCents: 80, // 800 × 9,975 % = 79,8 cents, arrondi à 80
      totalEnCents: 920,
    });
  });

  it("20,00 $ non taxable → total 20,00 $", () => {
    expect(calculerLigne(potDeMiel1kg).totalEnCents).toBe(2000);
  });
});

describe("produit non taxable (US-09, RM-16)", () => {
  it("pot de miel non taxable à 20,00 $ → TPS 0,00 $ et TVQ 0,00 $", () => {
    const ligne = calculerLigne(potDeMiel1kg);
    expect(ligne.tpsEnCents).toBe(0);
    expect(ligne.tvqEnCents).toBe(0);
    expect(ligne.totalEnCents).toBe(2000);
  });

  it("reste à 0 $ de taxes peu importe la quantité ou le rabais", () => {
    const ligne = calculerLigne({ ...potDeMiel1kg, quantite: 5 }, { pourcentageRabais: 15 });
    expect(ligne.tpsEnCents).toBe(0);
    expect(ligne.tvqEnCents).toBe(0);
    expect(ligne.totalEnCents).toBe(10000 - 1500);
  });

  it("un panier de produits non taxables n'a aucune taxe", () => {
    const { totaux } = calculerTotaux([potDeMiel1kg, { ...potDeMiel1kg, prixUnitaireEnCents: 1300, quantite: 3 }]);
    expect(totaux.tpsEnCents).toBe(0);
    expect(totaux.tvqEnCents).toBe(0);
    expect(totaux.totalEnCents).toBe(totaux.sousTotalEnCents);
  });
});

describe("calculerTotaux — panier mixte (RM-13)", () => {
  it("8,00 $ taxable + 20,00 $ non taxable = 28,00 $ → 29,20 $", () => {
    const { totaux } = calculerTotaux([bonbons, potDeMiel1kg]);
    expect(totaux).toEqual({
      sousTotalEnCents: 2800,
      rabaisEnCents: 0,
      tpsEnCents: 40,
      tvqEnCents: 80,
      totalEnCents: 2920,
    });
  });

  it("les totaux sont la somme des lignes", () => {
    const lignes: LigneACalculer[] = [
      { prixUnitaireEnCents: 1200, quantite: 1, statutTaxe: "NON_TAXABLE" },
      { prixUnitaireEnCents: 2000, quantite: 2, statutTaxe: "NON_TAXABLE" },
      { prixUnitaireEnCents: 799, quantite: 3, statutTaxe: "TAXABLE" },
      { prixUnitaireEnCents: 333, quantite: 1, statutTaxe: "TAXABLE" },
    ];
    const { lignes: calculees, totaux } = calculerTotaux(lignes);
    const somme = (cle: "tpsEnCents" | "tvqEnCents" | "totalEnCents") =>
      calculees.reduce((total, l) => total + l[cle], 0);
    expect(totaux.tpsEnCents).toBe(somme("tpsEnCents"));
    expect(totaux.tvqEnCents).toBe(somme("tvqEnCents"));
    expect(totaux.totalEnCents).toBe(somme("totalEnCents"));
  });

  it("panier de la maquette : 60,00 $ → 61,20 $", () => {
    const { totaux } = calculerTotaux([
      { prixUnitaireEnCents: 1200, quantite: 1, statutTaxe: "NON_TAXABLE" },
      { prixUnitaireEnCents: 2000, quantite: 2, statutTaxe: "NON_TAXABLE" },
      bonbons,
    ]);
    expect(totaux.totalEnCents).toBe(6120);
  });

  it("panier vide → tout à 0", () => {
    expect(calculerTotaux([]).totaux).toEqual({
      sousTotalEnCents: 0,
      rabaisEnCents: 0,
      tpsEnCents: 0,
      tvqEnCents: 0,
      totalEnCents: 0,
    });
  });
});

describe("arrondi taxe par taxe, demi-cent vers le haut", () => {
  it("arrondit une fraction à l'entier, demi vers le haut", () => {
    expect(arrondirFraction(675, 10)).toBe(68); // 67,5 → 68
    expect(arrondirFraction(665, 10)).toBe(67); // 66,5 → 67 (pas d'arrondi au pair)
    expect(arrondirFraction(798, 10)).toBe(80); // 79,8 → 80
    expect(arrondirFraction(794, 10)).toBe(79); // 79,4 → 79
    expect(arrondirFraction(0, 10)).toBe(0);
  });

  it("TPS de 1350 cents = 67,5 → 68 cents", () => {
    const ligne = calculerLigne({ prixUnitaireEnCents: 1350, quantite: 1, statutTaxe: "TAXABLE" });
    expect(ligne.tpsEnCents).toBe(68);
    expect(ligne.tvqEnCents).toBe(135); // 134,6625 → 135
  });

  it("chaque taxe est arrondie sur sa propre ligne, pas sur le total", () => {
    // 3 lignes de 7 cents : TVQ par ligne = 0,69825 → 1 cent, donc 3 cents au total.
    // Arrondie sur le total (21 cents × 9,975 % = 2,09), elle aurait donné 2 cents.
    const ligne7 = { prixUnitaireEnCents: 7, quantite: 1, statutTaxe: "TAXABLE" } as const;
    const { totaux } = calculerTotaux([ligne7, ligne7, ligne7]);
    expect(totaux.tvqEnCents).toBe(3);
  });
});

describe("rabais (US-19)", () => {
  it("10 % sur 20,00 $ taxable → rabais 2,00 $, taxes sur 18,00 $, total 20,70 $", () => {
    expect(
      calculerLigne({ ...potDeMiel1kg, statutTaxe: "TAXABLE" }, { pourcentageRabais: 10 }),
    ).toEqual({ montantEnCents: 2000, rabaisEnCents: 200, tpsEnCents: 90, tvqEnCents: 180, totalEnCents: 2070 });
  });

  it("10 % sur 20,00 $ non taxable → total 18,00 $", () => {
    expect(calculerLigne(potDeMiel1kg, { pourcentageRabais: 10 }).totalEnCents).toBe(1800);
  });

  it("100 % → ligne gratuite, sans taxes", () => {
    expect(calculerLigne(bonbons, { pourcentageRabais: 100 }).totalEnCents).toBe(0);
  });
});

describe("taxes non perçues sous le seuil (option de RM-17)", () => {
  it("percevoirTaxes: false → aucune taxe, même sur un produit taxable", () => {
    const ligne = calculerLigne(bonbons, { percevoirTaxes: false });
    expect(ligne.tpsEnCents).toBe(0);
    expect(ligne.tvqEnCents).toBe(0);
    expect(ligne.totalEnCents).toBe(800);
  });
});

describe("entrées invalides", () => {
  it.each([
    [{ ...bonbons, quantite: -1 }],
    [{ ...bonbons, quantite: 1.5 }],
    [{ ...bonbons, prixUnitaireEnCents: 7.99 }],
    [{ ...bonbons, prixUnitaireEnCents: -800 }],
  ])("refuse une ligne invalide %o", (ligne) => {
    expect(() => calculerLigne(ligne)).toThrow(RangeError);
  });

  it.each([-1, 101, 12.5])("refuse un pourcentage de rabais de %d", (pourcentageRabais) => {
    expect(() => calculerLigne(bonbons, { pourcentageRabais })).toThrow(RangeError);
  });
});

describe("seuil de 30 000 $ (US-17, RM-17)", () => {
  const SEUIL = 3_000_000;

  it("10 000 $ vendus avant la commande → aucune taxe", () => {
    expect(doitPercevoirTaxes({ ventesAnneeEnCents: 1_000_000, commandeEnCents: 920, seuilEnCents: SEUIL })).toBe(false);
  });

  it("30 000 $ vendus avant la commande → taxes calculées", () => {
    expect(doitPercevoirTaxes({ ventesAnneeEnCents: 3_000_000, commandeEnCents: 800, seuilEnCents: SEUIL })).toBe(true);
  });

  it("29 999 $ vendus + une commande qui fait dépasser 30 000 $ → taxes calculées", () => {
    expect(doitPercevoirTaxes({ ventesAnneeEnCents: 2_999_900, commandeEnCents: 2000, seuilEnCents: SEUIL })).toBe(true);
  });

  it("total pile à 30 000,00 $ → pas de taxes; 30 000,01 $ → taxes", () => {
    expect(doitPercevoirTaxes({ ventesAnneeEnCents: 2_999_000, commandeEnCents: 1000, seuilEnCents: SEUIL })).toBe(false);
    expect(doitPercevoirTaxes({ ventesAnneeEnCents: 2_999_000, commandeEnCents: 1001, seuilEnCents: SEUIL })).toBe(true);
  });

  it("une fois le seuil dépassé, les taxes s'appliquent à toute la commande", () => {
    const percevoirTaxes = doitPercevoirTaxes({ ventesAnneeEnCents: 2_999_900, commandeEnCents: 2800, seuilEnCents: SEUIL });
    const { totaux } = calculerTotaux([bonbons, potDeMiel1kg], { percevoirTaxes });
    expect(totaux.totalEnCents).toBe(2920);
  });

  it("sous le seuil, le récapitulatif affiche 0,00 $ de taxes peu importe le statut taxable", () => {
    const percevoirTaxes = doitPercevoirTaxes({ ventesAnneeEnCents: 1_000_000, commandeEnCents: 2800, seuilEnCents: SEUIL });
    const { totaux } = calculerTotaux([bonbons, potDeMiel1kg], { percevoirTaxes });
    expect(totaux.tpsEnCents).toBe(0);
    expect(totaux.tvqEnCents).toBe(0);
    expect(totaux.totalEnCents).toBe(2800);
  });
});

describe("lireSeuilTaxes (SEUIL_TAXES_CENTS)", () => {
  it("vaut 30 000 $ si la variable est absente ou vide", () => {
    expect(lireSeuilTaxes(undefined)).toBe(SEUIL_TAXES_PAR_DEFAUT_EN_CENTS);
    expect(lireSeuilTaxes("")).toBe(3_000_000);
  });

  it("lit une valeur en cents", () => {
    expect(lireSeuilTaxes("500000")).toBe(500_000);
  });

  it.each(["30000.50", "-1", "trente mille"])("refuse « %s »", (valeur) => {
    expect(() => lireSeuilTaxes(valeur)).toThrow(RangeError);
  });
});

describe("année civile à l'heure du Québec", () => {
  it("commence le 1er janvier à minuit HNE (5 h UTC) et finit le 1er janvier suivant", () => {
    const { debut, fin } = bornesAnneeCivile(2026);
    expect(debut.toISOString()).toBe("2026-01-01T05:00:00.000Z");
    expect(fin.toISOString()).toBe("2027-01-01T05:00:00.000Z");
  });

  it("le 31 décembre à 23 h 30 au Québec fait encore partie de l'année", () => {
    expect(anneeCivile(new Date("2026-12-31T23:30:00-05:00"))).toBe(2026);
    expect(anneeCivile(new Date("2027-01-01T00:00:00-05:00"))).toBe(2027);
  });
});
