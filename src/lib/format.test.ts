import { describe, expect, it } from "vitest";
// Import par l'alias « @/ » : vérifie aussi la configuration de Vitest (#35)
import { formaterPrix, libelleStatutCommande, lireNumeroCommande } from "@/lib/format";

// Intl insère une espace insécable avant « $ » : on la normalise pour comparer.
const texte = (s: string) => s.replace(/\s/g, " ");

describe("formaterPrix", () => {
  it("affiche des cents en dollars canadiens, format québécois", () => {
    expect(texte(formaterPrix(1300))).toBe("13,00 $");
    expect(texte(formaterPrix(6120))).toBe("61,20 $");
    expect(texte(formaterPrix(0))).toBe("0,00 $");
  });
});

describe("libelleStatutCommande", () => {
  it("donne un libellé clair pour chacun des quatre statuts (US-27)", () => {
    expect(libelleStatutCommande("EN_ATTENTE")).toBe("En attente de paiement");
    expect(libelleStatutCommande("PAYEE")).toBe("Payée");
    expect(libelleStatutCommande("ANNULEE")).toBe("Annulée — paiement non finalisé");
    expect(libelleStatutCommande("REMBOURSEE")).toBe("Remboursée");
  });
});

describe("lireNumeroCommande", () => {
  it("accepte un entier positif", () => {
    expect(lireNumeroCommande("12")).toBe(12);
    expect(lireNumeroCommande("1")).toBe(1);
  });

  it.each(["0", "-1", "1.5", "abc", "12abc", "", " 12", "1e3", "9999999999"])("refuse « %s »", (valeur) => {
    expect(lireNumeroCommande(valeur)).toBeNull();
  });
});
