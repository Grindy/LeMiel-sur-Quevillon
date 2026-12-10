import { describe, expect, it } from "vitest";
import {
  abonnementDeFacture,
  decisionEnregistrement,
  donneesAbonnement,
  estPremiereFacture,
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

  it("fin de période : la plus tardive des éléments", () => {
    const items = {
      data: [
        { current_period_end: FIN_PERIODE - 100, price: { id: "price_amis" } },
        { current_period_end: FIN_PERIODE, price: { id: "price_autre" } },
      ],
    };
    expect(donneesAbonnement(abonnement({ items }))?.finPeriodeCourante).toEqual(new Date(FIN_PERIODE * 1000));
  });

  it("statut inconnu ou aucun élément → null", () => {
    expect(donneesAbonnement(abonnement({ status: "nouveau_statut" }))).toBeNull();
    expect(donneesAbonnement(abonnement({ items: { data: [] } }))).toBeNull();
  });
});

describe("decisionEnregistrement (#79)", () => {
  it("aucune ligne → creer", () => {
    expect(decisionEnregistrement(null, { stripeSubscriptionId: "sub_nouveau", statut: "INCOMPLET" })).toBe("creer");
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

describe("abonnementDeFacture et estPremiereFacture (#79)", () => {
  it("abonnement lu dans parent.subscription_details (identifiant ou objet)", () => {
    const parent = (subscription: string | { id: string }) => ({ subscription_details: { subscription } });
    expect(abonnementDeFacture({ billing_reason: null, parent: parent("sub_1") })).toBe("sub_1");
    expect(abonnementDeFacture({ billing_reason: null, parent: parent({ id: "sub_2" }) })).toBe("sub_2");
  });

  it("facture sans abonnement → null", () => {
    expect(abonnementDeFacture({ billing_reason: "manual", parent: null })).toBeNull();
    expect(abonnementDeFacture({ billing_reason: "manual", parent: { subscription_details: null } })).toBeNull();
  });

  it("reçu de bienvenue seulement à la création de l'abonnement", () => {
    expect(estPremiereFacture({ billing_reason: "subscription_create" })).toBe(true);
    expect(estPremiereFacture({ billing_reason: "subscription_cycle" })).toBe(false);
    expect(estPremiereFacture({ billing_reason: null })).toBe(false);
  });
});
