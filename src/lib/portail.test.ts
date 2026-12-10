import { describe, expect, it } from "vitest";
import { abonnementAGerer, adresseRetourPortail, estPageRetourPortail } from "@/lib/portail";

const ORIGINE = "https://lemiel.exemple.com";

describe("adresseRetourPortail (#81)", () => {
  it.each(["/amis-du-rucher", "/compte"])("page permise %s", (page) => {
    expect(estPageRetourPortail(page)).toBe(true);
    expect(adresseRetourPortail(ORIGINE, page)).toBe(`${ORIGINE}${page}`);
  });

  it.each([
    "https://pirate.exemple.com",
    "//pirate.exemple.com",
    "/compte/../admin",
    "/admin",
    "",
    undefined,
    42,
  ])("page refusée %s → /amis-du-rucher", (page) => {
    expect(estPageRetourPortail(page)).toBe(false);
    expect(adresseRetourPortail(ORIGINE, page)).toBe(`${ORIGINE}/amis-du-rucher`);
  });
});

describe("abonnementAGerer (revue #159)", () => {
  it.each(["ACTIF", "EN_RETARD", "IMPAYE"] as const)("%s : abonnement ouvert chez Stripe → portail", (statut) => {
    expect(abonnementAGerer({ statut })).toBe(true);
  });

  it.each(["ANNULE", "INCOMPLET"] as const)("%s : rien à gérer", (statut) => {
    expect(abonnementAGerer({ statut })).toBe(false);
  });

  it("aucun abonnement : rien à gérer", () => {
    expect(abonnementAGerer(null)).toBe(false);
    expect(abonnementAGerer(undefined)).toBe(false);
  });
});
