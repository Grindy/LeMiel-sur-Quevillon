import { describe, expect, it } from "vitest";
import { donneesAnonymisees, NOM_ANONYME, PRENOM_ANONYME } from "@/lib/anonymisation";

describe("donneesAnonymisees", () => {
  const maintenant = new Date("2026-12-09T15:00:00Z");

  it("remplace le prénom, le nom, le courriel et le téléphone par des valeurs neutres", () => {
    const donnees = donneesAnonymisees("cl123", maintenant);
    expect(donnees).toEqual({
      prenom: PRENOM_ANONYME,
      nom: NOM_ANONYME,
      courriel: "supprime-cl123@anonyme.invalid",
      telephone: null,
      clerkId: null,
      stripeCustomerId: null,
      anonymiseLe: maintenant,
    });
  });

  it("donne un courriel différent à chaque fiche (courriel unique dans la BD)", () => {
    expect(donneesAnonymisees("a").courriel).not.toBe(donneesAnonymisees("b").courriel);
  });

  it("n'utilise qu'un domaine réservé, où aucun courriel ne peut être livré", () => {
    expect(donneesAnonymisees("a").courriel.endsWith(".invalid")).toBe(true);
  });
});
