import { describe, expect, it } from "vitest";
import { abonnementEncoreFacture, estAmiDuRucher } from "@/lib/abonnement";

const maintenant = new Date("2026-12-05T12:00:00-05:00");
const jours = (n: number) => new Date(maintenant.getTime() + n * 24 * 60 * 60 * 1000);

describe("estAmiDuRucher (RM-05, RM-06)", () => {
  it("sans abonnement → non", () => {
    expect(estAmiDuRucher(null, maintenant)).toBe(false);
    expect(estAmiDuRucher(undefined, maintenant)).toBe(false);
  });

  // Un abonnement annulé pour la fin de la période (annuleFinPeriode, RM-09) reste ACTIF jusqu'à
  // ce que Stripe le passe à ANNULE : il est donc couvert par ce cas.
  it("ACTIF → oui", () => {
    expect(estAmiDuRucher({ statut: "ACTIF", graceJusquA: null }, maintenant)).toBe(true);
  });

  it("EN_RETARD dans la période de grâce de 7 jours → oui", () => {
    expect(estAmiDuRucher({ statut: "EN_RETARD", graceJusquA: jours(3) }, maintenant)).toBe(true);
  });

  it("EN_RETARD après la période de grâce → non", () => {
    expect(estAmiDuRucher({ statut: "EN_RETARD", graceJusquA: jours(-1) }, maintenant)).toBe(false);
  });

  it("EN_RETARD à la seconde exacte de la fin de la grâce → non", () => {
    expect(estAmiDuRucher({ statut: "EN_RETARD", graceJusquA: maintenant }, maintenant)).toBe(false);
  });

  it("EN_RETARD sans date de grâce → non", () => {
    expect(estAmiDuRucher({ statut: "EN_RETARD", graceJusquA: null }, maintenant)).toBe(false);
  });

  it.each(["IMPAYE", "ANNULE", "INCOMPLET"] as const)("%s → non, même avec une date de grâce future", (statut) => {
    expect(estAmiDuRucher({ statut, graceJusquA: jours(3) }, maintenant)).toBe(false);
  });
});

describe("abonnementEncoreFacture (US-28)", () => {
  it("sans abonnement → non", () => {
    expect(abonnementEncoreFacture(null)).toBe(false);
  });

  it("ACTIF, EN_RETARD ou IMPAYE et pas annulé → oui", () => {
    for (const statut of ["ACTIF", "EN_RETARD", "IMPAYE"] as const) {
      expect(abonnementEncoreFacture({ statut, annuleFinPeriode: false })).toBe(true);
    }
  });

  it("annulé pour la fin de la période (RM-09) → non", () => {
    expect(abonnementEncoreFacture({ statut: "ACTIF", annuleFinPeriode: true })).toBe(false);
  });

  it("ANNULE ou INCOMPLET → non", () => {
    expect(abonnementEncoreFacture({ statut: "ANNULE", annuleFinPeriode: false })).toBe(false);
    expect(abonnementEncoreFacture({ statut: "INCOMPLET", annuleFinPeriode: false })).toBe(false);
  });
});
