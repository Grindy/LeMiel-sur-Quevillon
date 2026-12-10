import { describe, expect, it } from "vitest";
import { messageRefus } from "@/lib/refus";

describe("messageRefus (US-05)", () => {
  it("aucune erreur : le client a seulement quitté la page de paiement", () => {
    expect(messageRefus(null)).toBeNull();
    expect(messageRefus(undefined)).toBeNull();
  });

  it("carte 4000 0000 0000 9995 : fonds insuffisants (message du cahier)", () => {
    expect(messageRefus({ code: "card_declined", decline_code: "insufficient_funds", type: "card_error" })).toBe(
      "Fonds insuffisants, essayez une autre carte.",
    );
  });

  it("carte 4000 0027 6000 3184 : authentification échouée", () => {
    expect(messageRefus({ code: "payment_intent_authentication_failure", type: "invalid_request_error" })).toBe(
      "L'authentification de votre carte a échoué. Réessayez avec une autre carte.",
    );
  });

  it("refus connu par son code seulement (ex. carte expirée)", () => {
    expect(messageRefus({ code: "expired_card" })).toBe("Cette carte est expirée. Réessayez avec une autre carte.");
  });

  it("refus inconnu : message général de la maquette", () => {
    expect(messageRefus({ code: "card_declined", decline_code: "do_not_honor" })).toBe(
      "Votre carte a été refusée. Réessayez avec une autre carte.",
    );
    expect(messageRefus({})).toBe("Votre carte a été refusée. Réessayez avec une autre carte.");
  });
});
