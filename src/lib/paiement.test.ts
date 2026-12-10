import { describe, expect, it } from "vitest";
import { analyserSessionTerminee, type SessionTerminee } from "@/lib/paiement";

const session = (modifs: Partial<SessionTerminee>): SessionTerminee => ({
  id: "cs_1",
  mode: "payment",
  payment_status: "paid",
  payment_intent: "pi_1",
  client_reference_id: "cmd_1",
  metadata: { commandeId: "cmd_1" },
  ...modifs,
});

describe("analyserSessionTerminee (#63)", () => {
  it("session payée : donne la commande, la session et le PaymentIntent", () => {
    expect(analyserSessionTerminee(session({}))).toEqual({
      type: "payee",
      commandeId: "cmd_1",
      sessionId: "cs_1",
      paymentIntentId: "pi_1",
    });
  });

  it("retrouve la commande par client_reference_id si metadata est absent", () => {
    const resultat = analyserSessionTerminee(session({ metadata: null, client_reference_id: "cmd_2" }));
    expect(resultat).toMatchObject({ type: "payee", commandeId: "cmd_2" });
  });

  it("accepte un PaymentIntent développé (objet) ou absent", () => {
    expect(analyserSessionTerminee(session({ payment_intent: { id: "pi_2" } }))).toMatchObject({ paymentIntentId: "pi_2" });
    expect(analyserSessionTerminee(session({ payment_intent: null }))).toMatchObject({ paymentIntentId: null });
  });

  it("session d'abonnement : laissée à #79", () => {
    expect(analyserSessionTerminee(session({ mode: "subscription" }))).toEqual({ type: "abonnement" });
  });

  it("paiement pas encore reçu : rien à faire", () => {
    expect(analyserSessionTerminee(session({ payment_status: "unpaid" }))).toEqual({ type: "non-payee" });
  });

  it("session sans commande (pas créée par le site)", () => {
    expect(analyserSessionTerminee(session({ metadata: {}, client_reference_id: null }))).toEqual({
      type: "sans-commande",
    });
  });
});
