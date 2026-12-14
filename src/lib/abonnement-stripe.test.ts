import { describe, expect, it } from "vitest";
import {
  abonnementDeFacture,
  avisEchecPaiement,
  decisionEnregistrement,
  donneesAbonnement,
  DUREE_GRACE_MS,
  graceAFixer,
  paiementAbonnement,
  recuAbonnement,
  statutDepuisStripe,
  type AbonnementLu,
} from "@/lib/abonnement-stripe";

// 10 janvier 2027, 00 h UTC
const FIN_PERIODE = 1_799_539_200;

function abonnement(modifs: Partial<AbonnementLu> = {}): AbonnementLu {
  return {
    id: "sub_nouveau",
    status: "active",
    cancel_at_period_end: false,
    cancel_at: null,
    metadata: { utilisateurId: "u1" },
    items: { data: [{ current_period_end: FIN_PERIODE, price: { id: "price_amis" } }] },
    ...modifs,
  };
}

describe("statutDepuisStripe (#79)", () => {
  it.each([
    ["active", "ACTIF"],
    ["trialing", "ACTIF"],
    ["past_due", "EN_RETARD"],
    ["unpaid", "IMPAYE"],
    ["paused", "IMPAYE"],
    ["canceled", "ANNULE"],
    ["incomplete", "INCOMPLET"],
    ["incomplete_expired", "INCOMPLET"],
  ])("%s → %s", (stripe, attendu) => {
    expect(statutDepuisStripe(stripe)).toBe(attendu);
  });

  it("statut inconnu → null", () => {
    expect(statutDepuisStripe("nouveau_statut")).toBeNull();
  });
});

describe("donneesAbonnement (#79)", () => {
  it("abonnement actif : statut, prix, fin de période et grâce effacée", () => {
    expect(donneesAbonnement(abonnement())).toEqual({
      stripeSubscriptionId: "sub_nouveau",
      stripePriceId: "price_amis",
      statut: "ACTIF",
      finPeriodeCourante: new Date(FIN_PERIODE * 1000),
      annuleFinPeriode: false,
      graceJusquA: null,
    });
  });

  it("en retard : la période de grâce n'est pas touchée (fixée par #83)", () => {
    const donnees = donneesAbonnement(abonnement({ status: "past_due" }));
    expect(donnees?.statut).toBe("EN_RETARD");
    expect(donnees).not.toHaveProperty("graceJusquA");
  });

  it.each([
    [{ cancel_at_period_end: true }, true],
    [{ cancel_at: FIN_PERIODE }, true],
    [{}, false],
  ])("annulation pour la fin de la période (RM-09) : %o → %s", (modifs, attendu) => {
    expect(donneesAbonnement(abonnement(modifs))?.annuleFinPeriode).toBe(attendu);
  });

  it("prix et fin de période viennent du même élément : celui du prix enregistré (revue #157)", () => {
    const items = {
      data: [
        { current_period_end: FIN_PERIODE, price: { id: "price_autre" } },
        { current_period_end: FIN_PERIODE - 100, price: { id: "price_amis" } },
      ],
    };
    const donnees = donneesAbonnement(abonnement({ items }), "price_amis");
    expect(donnees?.stripePriceId).toBe("price_amis");
    expect(donnees?.finPeriodeCourante).toEqual(new Date((FIN_PERIODE - 100) * 1000));
  });

  it("sans prix enregistré : le premier élément, prix et période ensemble", () => {
    const items = {
      data: [
        { current_period_end: FIN_PERIODE - 100, price: { id: "price_amis" } },
        { current_period_end: FIN_PERIODE, price: { id: "price_autre" } },
      ],
    };
    const donnees = donneesAbonnement(abonnement({ items }));
    expect(donnees?.stripePriceId).toBe("price_amis");
    expect(donnees?.finPeriodeCourante).toEqual(new Date((FIN_PERIODE - 100) * 1000));
  });

  it("statut inconnu ou aucun élément → null", () => {
    expect(donneesAbonnement(abonnement({ status: "nouveau_statut" }))).toBeNull();
    expect(donneesAbonnement(abonnement({ items: { data: [] } }))).toBeNull();
  });
});

describe("decisionEnregistrement (#79)", () => {
  it("aucune ligne → creer un abonnement ouvert", () => {
    for (const statut of ["ACTIF", "EN_RETARD", "IMPAYE"] as const) {
      expect(decisionEnregistrement(null, { stripeSubscriptionId: "sub_nouveau", statut })).toBe("creer");
    }
  });

  it("aucune ligne → ignorer un abonnement jamais payé ou annulé (revue #159)", () => {
    for (const statut of ["INCOMPLET", "ANNULE"] as const) {
      expect(decisionEnregistrement(null, { stripeSubscriptionId: "sub_nouveau", statut })).toBe("ignorer");
    }
  });

  it("même abonnement → mettre-a-jour, quel que soit le statut", () => {
    const existant = { stripeSubscriptionId: "sub_nouveau" };
    expect(decisionEnregistrement(existant, { stripeSubscriptionId: "sub_nouveau", statut: "ANNULE" })).toBe(
      "mettre-a-jour",
    );
  });

  it("réabonnement : un nouvel abonnement ouvert remplace l'ancien", () => {
    const existant = { stripeSubscriptionId: "sub_ancien" };
    for (const statut of ["ACTIF", "EN_RETARD", "IMPAYE"] as const) {
      expect(decisionEnregistrement(existant, { stripeSubscriptionId: "sub_nouveau", statut })).toBe("mettre-a-jour");
    }
  });

  it("événement en retard d'un autre abonnement fermé : ignoré (le réabonnement actif reste)", () => {
    const existant = { stripeSubscriptionId: "sub_nouveau" };
    for (const statut of ["ANNULE", "INCOMPLET"] as const) {
      expect(decisionEnregistrement(existant, { stripeSubscriptionId: "sub_ancien", statut })).toBe("ignorer");
    }
  });
});

describe("abonnementDeFacture et recuAbonnement (#79)", () => {
  it("abonnement lu dans parent.subscription_details (identifiant ou objet)", () => {
    const parent = (subscription: string | { id: string }) => ({ subscription_details: { subscription } });
    expect(abonnementDeFacture({ parent: parent("sub_1") })).toBe("sub_1");
    expect(abonnementDeFacture({ parent: parent({ id: "sub_2" }) })).toBe("sub_2");
  });

  it("facture sans abonnement → null", () => {
    expect(abonnementDeFacture({ parent: null })).toBeNull();
    expect(abonnementDeFacture({ parent: { subscription_details: null } })).toBeNull();
  });

  it("reçu de bienvenue à la création, reçu de renouvellement chaque mois", () => {
    expect(recuAbonnement({ billing_reason: "subscription_create", total: 345 })).toBe("bienvenue");
    expect(recuAbonnement({ billing_reason: "subscription_cycle", total: 345 })).toBe("renouvellement");
  });

  it("aucun reçu pour une autre raison ou une facture à 0 $ (revue #157)", () => {
    expect(recuAbonnement({ billing_reason: "subscription_update", total: 120 })).toBeNull();
    expect(recuAbonnement({ billing_reason: null, total: 345 })).toBeNull();
    expect(recuAbonnement({ billing_reason: "subscription_cycle", total: 0 })).toBeNull();
    expect(recuAbonnement({ billing_reason: "subscription_create", total: 0 })).toBeNull();
  });
});

describe("graceAFixer (RM-05, revue #159)", () => {
  const maintenant = new Date("2027-01-10T12:00:00Z");
  const finGrace = new Date(maintenant.getTime() + DUREE_GRACE_MS);

  it("premier passage à EN_RETARD : grâce de 7 jours à partir de maintenant", () => {
    const existant = { stripeSubscriptionId: "sub_1", graceJusquA: null };
    expect(graceAFixer(existant, { stripeSubscriptionId: "sub_1", statut: "EN_RETARD" }, maintenant)).toEqual(finGrace);
    expect(graceAFixer(null, { stripeSubscriptionId: "sub_1", statut: "EN_RETARD" }, maintenant)).toEqual(finGrace);
  });

  it("grâce déjà fixée pour le même abonnement : pas repoussée", () => {
    const existant = { stripeSubscriptionId: "sub_1", graceJusquA: new Date("2027-01-12T00:00:00Z") };
    expect(graceAFixer(existant, { stripeSubscriptionId: "sub_1", statut: "EN_RETARD" }, maintenant)).toBeUndefined();
  });

  it("grâce d'un ancien abonnement : nouvelle grâce pour le nouvel abonnement", () => {
    const existant = { stripeSubscriptionId: "sub_ancien", graceJusquA: new Date("2026-01-01T00:00:00Z") };
    expect(graceAFixer(existant, { stripeSubscriptionId: "sub_1", statut: "EN_RETARD" }, maintenant)).toEqual(finGrace);
  });

  it("autre statut que EN_RETARD : rien", () => {
    for (const statut of ["ACTIF", "IMPAYE", "ANNULE", "INCOMPLET"] as const) {
      expect(graceAFixer(null, { stripeSubscriptionId: "sub_1", statut }, maintenant)).toBeUndefined();
    }
  });
});

describe("avisEchecPaiement (US-13, #83)", () => {
  it("premier refus d'un renouvellement, abonnement en retard → avis", () => {
    expect(avisEchecPaiement({ billing_reason: "subscription_cycle", attempt_count: 1 }, "EN_RETARD")).toBe(true);
  });

  it("relances de Stripe → pas de 2e avis", () => {
    for (const attempt_count of [2, 3, 8]) {
      expect(avisEchecPaiement({ billing_reason: "subscription_cycle", attempt_count }, "EN_RETARD")).toBe(false);
    }
  });

  it("premier paiement refusé (page de paiement de Stripe) → pas d'avis", () => {
    expect(avisEchecPaiement({ billing_reason: "subscription_create", attempt_count: 1 }, "EN_RETARD")).toBe(false);
  });

  it("abonnement qui n'est pas en retard → pas d'avis", () => {
    for (const statut of ["ACTIF", "IMPAYE", "ANNULE", "INCOMPLET"] as const) {
      expect(avisEchecPaiement({ billing_reason: "subscription_cycle", attempt_count: 1 }, statut)).toBe(false);
    }
  });
});

describe("paiementAbonnement (RM-17, #111)", () => {
  const PAYEE_LE = 1_799_539_200; // 10 janvier 2027, 00 h UTC
  const facture = (modif: Partial<Parameters<typeof paiementAbonnement>[0]> = {}) => ({
    id: "in_1",
    parent: { subscription_details: { subscription: "sub_1" } },
    subtotal: 300,
    total_excluding_tax: 300,
    status_transitions: { paid_at: PAYEE_LE },
    ...modif,
  });

  it("montant avant taxes, date du paiement chez Stripe", () => {
    expect(paiementAbonnement(facture(), PAYEE_LE + 60)).toEqual({
      stripeInvoiceId: "in_1",
      stripeSubscriptionId: "sub_1",
      montantEnCents: 300,
      payeLe: new Date(PAYEE_LE * 1000),
    });
  });

  it("rabais déduit (total_excluding_tax), sinon le sous-total", () => {
    expect(paiementAbonnement(facture({ total_excluding_tax: 150 }), PAYEE_LE)?.montantEnCents).toBe(150);
    expect(paiementAbonnement(facture({ total_excluding_tax: null, subtotal: 300 }), PAYEE_LE)?.montantEnCents).toBe(300);
  });

  it("date de l'événement si paid_at est absent", () => {
    expect(paiementAbonnement(facture({ status_transitions: { paid_at: null } }), PAYEE_LE + 60)?.payeLe).toEqual(
      new Date((PAYEE_LE + 60) * 1000),
    );
  });

  it("rien pour une facture à 0 $ ou qui ne vient pas d'un abonnement", () => {
    expect(paiementAbonnement(facture({ total_excluding_tax: 0 }), PAYEE_LE)).toBeNull();
    expect(paiementAbonnement(facture({ parent: null }), PAYEE_LE)).toBeNull();
  });
});
