import { describe, expect, it } from "vitest";
import { tarifPlan } from "./plan";

describe("tarifPlan (#181)", () => {
  it("Amis du Rûcher : 3,00 $ + TPS 0,15 $ + TVQ 0,30 $ = 3,45 $ (grille tarifaire, section 3.3)", () => {
    expect(tarifPlan({ prixEnCents: 300 })).toEqual({
      prixEnCents: 300,
      tpsEnCents: 15,
      tvqEnCents: 30,
      totalEnCents: 345,
    });
  });

  it("suit le prix de la base, taxes arrondies séparément", () => {
    // 550 × 5 % = 27,5 → 28; 550 × 9,975 % = 54,86 → 55
    expect(tarifPlan({ prixEnCents: 550 })).toMatchObject({ tpsEnCents: 28, tvqEnCents: 55, totalEnCents: 633 });
  });
});
