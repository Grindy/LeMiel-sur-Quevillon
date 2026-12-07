import { describe, expect, it } from "vitest";
// Import par l'alias « @/ » : vérifie aussi la configuration de Vitest (#35)
import { formaterPrix, libelleStatutCommande } from "@/lib/format";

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
