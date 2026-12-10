import { describe, expect, it } from "vitest";
import {
  debutFenetre,
  LIMITE_PAR_MINUTE,
  limiteDepassee,
  PLAFOND_COMPTE,
  requetesEstimees,
} from "@/lib/limite-requetes";

describe("debutFenetre", () => {
  it("ramène au début de la minute", () => {
    expect(debutFenetre(new Date("2026-12-10T15:42:37.512Z"))).toEqual(new Date("2026-12-10T15:42:00.000Z"));
  });

  it("garde une heure déjà au début de la minute", () => {
    expect(debutFenetre(new Date("2026-12-10T15:42:00.000Z"))).toEqual(new Date("2026-12-10T15:42:00.000Z"));
  });
});

describe("requetesEstimees", () => {
  it("au début de la minute, compte toute la minute précédente", () => {
    expect(requetesEstimees(1, 8, new Date("2026-12-10T15:42:00Z"))).toBe(9);
  });

  it("à mi-minute, compte la moitié de la minute précédente", () => {
    expect(requetesEstimees(3, 8, new Date("2026-12-10T15:42:30Z"))).toBe(7);
  });
});

describe("limiteDepassee (ENF-04 : 10 requêtes par minute)", () => {
  const maintenant = new Date("2026-12-10T15:42:30Z");

  it("la limite est de 10 requêtes", () => {
    expect(LIMITE_PAR_MINUTE).toBe(10);
  });

  it("permet la 10e requête de la minute", () => {
    expect(limiteDepassee(10, 0, maintenant)).toBe(false);
  });

  it("refuse la 11e requête de la minute", () => {
    expect(limiteDepassee(11, 0, maintenant)).toBe(true);
  });

  it("refuse une rafale à cheval sur deux minutes", () => {
    // 10 requêtes à la fin de la minute précédente, puis 6 à mi-minute : 6 + 10 × 1/2 = 11
    expect(limiteDepassee(6, 10, maintenant)).toBe(true);
  });

  it("un utilisateur qui insiste n'allonge pas son attente (compte plafonné, revue #156)", () => {
    // 40 clics la minute précédente, enregistrés comme PLAFOND_COMPTE : à mi-minute,
    // 1 + 11 × 1/2 = 6,5 → permis, au lieu de 1 + 40 × 1/2 = 21 sans plafond
    expect(PLAFOND_COMPTE).toBe(11);
    expect(limiteDepassee(1, PLAFOND_COMPTE, maintenant)).toBe(false);
    expect(limiteDepassee(1, 40, maintenant)).toBe(true);
  });

  it("permet de nouveau après une minute sans requête", () => {
    // Minute précédente vide (rafale il y a plus d'une minute) : seule la requête en cours compte
    expect(limiteDepassee(1, 0, maintenant)).toBe(false);
  });
});
