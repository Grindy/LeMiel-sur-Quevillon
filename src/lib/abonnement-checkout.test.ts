import { describe, expect, it } from "vitest";
import {
  adressesRetourAbonnement,
  MESSAGE_DEJA_ABONNE,
  parametresSessionAbonnement,
  refusAbonnement,
  tauxTaxesAbonnement,
} from "./abonnement-checkout";

describe("refusAbonnement", () => {
  it("accepte un client sans abonnement", () => {
    expect(refusAbonnement({ abonnement: null, statutsStripe: [] })).toBeNull();
  });

  it.each(["ACTIF", "EN_RETARD", "IMPAYE"] as const)("refuse un abonnement %s en BD", (statut) => {
    expect(refusAbonnement({ abonnement: { statut }, statutsStripe: [] })).toBe(MESSAGE_DEJA_ABONNE);
  });

  it.each(["ANNULE", "INCOMPLET"] as const)("accepte le réabonnement après un abonnement %s", (statut) => {
    expect(refusAbonnement({ abonnement: { statut }, statutsStripe: ["canceled"] })).toBeNull();
  });

  it.each(["active", "trialing", "past_due", "unpaid"] as const)(
    "refuse si Stripe a déjà un abonnement %s (webhook pas encore arrivé)",
    (statut) => {
      expect(refusAbonnement({ abonnement: null, statutsStripe: ["canceled", statut] })).toBe(MESSAGE_DEJA_ABONNE);
    },
  );

  it("ne bloque pas sur un abonnement incomplet ou expiré chez Stripe", () => {
    expect(refusAbonnement({ abonnement: null, statutsStripe: ["incomplete", "incomplete_expired"] })).toBeNull();
  });
});

describe("tauxTaxesAbonnement", () => {
  it("n'applique aucune taxe sous le seuil (RM-17), même sans variables", () => {
    expect(tauxTaxesAbonnement(false, {})).toEqual([]);
  });

  it("applique la TPS puis la TVQ au-dessus du seuil", () => {
    expect(tauxTaxesAbonnement(true, { tps: "txr_tps", tvq: "txr_tvq" })).toEqual(["txr_tps", "txr_tvq"]);
  });

  it("refuse au-dessus du seuil si un taux manque", () => {
    expect(() => tauxTaxesAbonnement(true, { tps: "txr_tps" })).toThrow(/STRIPE_TAXE_TVQ/);
    expect(() => tauxTaxesAbonnement(true, { tvq: "txr_tvq" })).toThrow(/stripe:taxes/);
  });

  it("refuse une valeur d'exemple copiée de .env.example (revue #153)", () => {
    expect(() => tauxTaxesAbonnement(true, { tps: "txr_", tvq: "txr_tvq" })).toThrow(/invalide/);
    expect(() => tauxTaxesAbonnement(true, { tps: "txr_tps", tvq: "txr_..." })).toThrow(/invalide/);
  });
});

describe("adressesRetourAbonnement", () => {
  it("revient sur la page des Amis du Rûcher, sans barre oblique en double", () => {
    expect(adressesRetourAbonnement("https://exemple.com/")).toEqual({
      success_url: "https://exemple.com/amis-du-rucher?abonnement=succes&session_id={CHECKOUT_SESSION_ID}",
      cancel_url: "https://exemple.com/amis-du-rucher?abonnement=abandon",
    });
  });
});

describe("parametresSessionAbonnement", () => {
  const base = {
    clientStripeId: "cus_1",
    plan: { nom: "Amis du Rûcher", prixEnCents: 300 },
    utilisateurId: "u1",
    origine: "http://localhost:3000",
  };

  const ligne = {
    quantity: 1,
    price_data: {
      currency: "cad",
      unit_amount: 300,
      recurring: { interval: "month" },
      tax_behavior: "exclusive",
      product_data: { name: "Amis du Rûcher" },
    },
  };

  it("crée une session en mode abonnement liée au client et à l'utilisateur", () => {
    const params = parametresSessionAbonnement({ ...base, tauxTaxes: [] });
    expect(params).toMatchObject({
      mode: "subscription",
      customer: "cus_1",
      client_reference_id: "u1",
      metadata: { utilisateurId: "u1" },
      subscription_data: { metadata: { utilisateurId: "u1" } },
      locale: "fr-CA",
      success_url: "http://localhost:3000/amis-du-rucher?abonnement=succes&session_id={CHECKOUT_SESSION_ID}",
    });
    expect(params.line_items).toEqual([ligne]);
  });

  it("ajoute les taux de taxes à la ligne quand il y en a", () => {
    const params = parametresSessionAbonnement({ ...base, tauxTaxes: ["txr_tps", "txr_tvq"] });
    expect(params.line_items).toEqual([{ ...ligne, tax_rates: ["txr_tps", "txr_tvq"] }]);
  });
});
