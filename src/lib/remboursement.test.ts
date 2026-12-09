import { describe, expect, it } from "vitest";
import { analyserRemboursement, type PaiementRembourse } from "@/lib/remboursement";

const paiement = (modifs: Partial<PaiementRembourse>): PaiementRembourse => ({
  id: "ch_1",
  amount: 2000,
  amount_refunded: 2000,
  refunded: true,
  payment_intent: "pi_1",
  metadata: { commandeId: "cmd_1" },
  ...modifs,
});

describe("analyserRemboursement (RM-04)", () => {
  it("remboursement total : donne le PaymentIntent et la commande", () => {
    expect(analyserRemboursement(paiement({}))).toEqual({
      type: "total",
      paymentIntentId: "pi_1",
      commandeId: "cmd_1",
    });
  });

  it("accepte un PaymentIntent développé (objet) ou absent, et des métadonnées absentes", () => {
    expect(analyserRemboursement(paiement({ payment_intent: { id: "pi_2" }, metadata: {} }))).toEqual({
      type: "total",
      paymentIntentId: "pi_2",
      commandeId: null,
    });
    expect(analyserRemboursement(paiement({ payment_intent: null, metadata: null }))).toEqual({
      type: "total",
      paymentIntentId: null,
      commandeId: null,
    });
  });

  it("remboursement partiel : la commande n'est pas marquée remboursée", () => {
    expect(analyserRemboursement(paiement({ amount_refunded: 500, refunded: false }))).toEqual({
      type: "partiel",
      montantRembourseEnCents: 500,
      montantEnCents: 2000,
    });
  });
});
