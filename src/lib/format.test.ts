import { describe, expect, it } from "vitest";
// Import par l'alias « @/ » : vérifie aussi la configuration de Vitest (#35)
import { formaterPrix } from "@/lib/format";

// Intl insère une espace insécable avant « $ » : on la normalise pour comparer.
const texte = (s: string) => s.replace(/\s/g, " ");

describe("formaterPrix", () => {
  it("affiche des cents en dollars canadiens, format québécois", () => {
    expect(texte(formaterPrix(1300))).toBe("13,00 $");
    expect(texte(formaterPrix(6120))).toBe("61,20 $");
    expect(texte(formaterPrix(0))).toBe("0,00 $");
  });
});
