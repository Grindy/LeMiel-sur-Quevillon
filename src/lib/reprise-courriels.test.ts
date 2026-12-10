import { describe, expect, it } from "vitest";
import { DELAI_AVANT_REPRISE_MS, messageRenvoi, payeeAvantReprise } from "@/lib/reprise-courriels";

describe("payeeAvantReprise (#154)", () => {
  it("ne signale une commande que 5 minutes après son paiement", () => {
    expect(DELAI_AVANT_REPRISE_MS).toBe(5 * 60 * 1000);
    expect(payeeAvantReprise(new Date("2026-12-10T15:42:00Z"))).toEqual(new Date("2026-12-10T15:37:00Z"));
  });
});

describe("messageRenvoi (#154)", () => {
  it("les deux courriels envoyés", () => {
    expect(messageRenvoi(12, { recu: "envoye", livraison: "envoye" })).toEqual({
      ok: true,
      message: "Commande n° 12 : courriels envoyés (le reçu au client et la copie au bénévole livreur).",
    });
  });

  it("seulement la copie au livreur manquait", () => {
    expect(messageRenvoi(12, { recu: "deja", livraison: "envoye" })).toEqual({
      ok: true,
      message: "Commande n° 12 : courriel envoyé (la copie au bénévole livreur).",
    });
  });

  it("un échec l'emporte, avec les variables à vérifier", () => {
    const resultat = messageRenvoi(12, { recu: "envoye", livraison: "echec" });
    expect(resultat.ok).toBe(false);
    expect(resultat.message).toContain("la copie au bénévole livreur");
    expect(resultat.message).toContain("COURRIEL_LIVRAISON");
  });

  it("compte supprimé : aucun reçu possible, la copie au livreur part quand même", () => {
    expect(messageRenvoi(12, { recu: "sans-courriel", livraison: "envoye" })).toEqual({
      ok: true,
      message:
        "Commande n° 12 : courriel envoyé (la copie au bénévole livreur). Le compte du client est supprimé : aucun reçu ne peut lui être envoyé.",
    });
  });

  it("rien à renvoyer", () => {
    expect(messageRenvoi(12, { recu: "deja", livraison: "deja" })).toEqual({
      ok: true,
      message: "Commande n° 12 : rien à renvoyer.",
    });
  });
});
