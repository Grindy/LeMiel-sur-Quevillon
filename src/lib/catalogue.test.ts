import { describe, expect, it } from "vitest";
import type { Prisma, StatutProduit } from "@prisma/client";
import { etatStock, filtreCatalogue, statutApresEnregistrement } from "@/lib/catalogue";

const maintenant = new Date("2026-12-07T12:00:00-05:00");
const JOUR = 24 * 60 * 60 * 1000;
const ilYA = (jours: number) => new Date(maintenant.getTime() - jours * JOUR);

// Applique le filtre Prisma à un produit, comme le ferait la base (seulement les opérateurs utilisés)
function estVisible(produit: { statut: StatutProduit; epuiseLe: Date | null }) {
  const conditions = filtreCatalogue(maintenant).OR as Prisma.ProduitWhereInput[];
  return conditions.some((condition) => {
    if (condition.statut !== produit.statut) return false;
    const gte = (condition.epuiseLe as Prisma.DateTimeNullableFilter | undefined)?.gte;
    if (gte === undefined) return true;
    return produit.epuiseLe !== null && produit.epuiseLe.getTime() >= new Date(gte).getTime();
  });
}

describe("filtreCatalogue (RM-11)", () => {
  it("produit EN_STOCK → visible", () => {
    expect(estVisible({ statut: "EN_STOCK", epuiseLe: null })).toBe(true);
  });

  it("produit BROUILLON → jamais visible", () => {
    expect(estVisible({ statut: "BROUILLON", epuiseLe: null })).toBe(false);
  });

  it.each([
    [0, true],
    [10, true],
    [29, true],
    [30, true],
    [31, false],
    [45, false],
  ])("épuisé depuis %i jours → visible : %s", (jours, visible) => {
    expect(estVisible({ statut: "EPUISE", epuiseLe: ilYA(jours) })).toBe(visible);
  });

  it("EPUISE sans date d'épuisement → masqué", () => {
    expect(estVisible({ statut: "EPUISE", epuiseLe: null })).toBe(false);
  });
});

describe("etatStock", () => {
  it("stock tombé à 0 → EPUISE daté de maintenant", () => {
    expect(etatStock(0, null, maintenant)).toEqual({ statut: "EPUISE", epuiseLe: maintenant });
  });

  it("déjà épuisé → la date d'épuisement est conservée", () => {
    expect(etatStock(0, ilYA(12), maintenant)).toEqual({ statut: "EPUISE", epuiseLe: ilYA(12) });
  });

  it("réapprovisionné → EN_STOCK sans date d'épuisement", () => {
    expect(etatStock(5, ilYA(12), maintenant)).toEqual({ statut: "EN_STOCK", epuiseLe: null });
  });

  it("toujours en stock → EN_STOCK", () => {
    expect(etatStock(98, null, maintenant)).toEqual({ statut: "EN_STOCK", epuiseLe: null });
  });
});

describe("statutApresEnregistrement (#44, #46)", () => {
  it("création non publiée → BROUILLON", () => {
    expect(statutApresEnregistrement(false, 40, null, maintenant)).toEqual({ statut: "BROUILLON", epuiseLe: null });
  });

  it("création publiée → EN_STOCK", () => {
    expect(statutApresEnregistrement(true, 40, null, maintenant)).toEqual({ statut: "EN_STOCK", epuiseLe: null });
  });

  it("brouillon publié (BROUILLON → EN_STOCK)", () => {
    expect(statutApresEnregistrement(true, 12, null, maintenant).statut).toBe("EN_STOCK");
  });

  it("produit publié dont la quantité passe à 0 → EPUISE daté de maintenant", () => {
    expect(statutApresEnregistrement(true, 0, null, maintenant)).toEqual({ statut: "EPUISE", epuiseLe: maintenant });
  });

  it("produit épuisé modifié sans réapprovisionnement → date d'épuisement conservée", () => {
    expect(statutApresEnregistrement(true, 0, ilYA(5), maintenant).epuiseLe).toEqual(ilYA(5));
  });

  it("produit publié remis en brouillon → BROUILLON sans date d'épuisement", () => {
    expect(statutApresEnregistrement(false, 0, ilYA(5), maintenant)).toEqual({ statut: "BROUILLON", epuiseLe: null });
  });
});
