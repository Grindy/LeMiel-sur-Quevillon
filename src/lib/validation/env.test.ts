import { describe, expect, it } from "vitest";
import { validerEnv, validerVariable } from "@/lib/validation/env";

// Valeurs fictives
const base = {
  DATABASE_URL: "postgresql://u:m@localhost:5432/essai",
  NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY: "pk_test_x",
  CLERK_SECRET_KEY: "sk_test_x",
  STRIPE_SECRET_KEY: "sk_test_x",
  STRIPE_WEBHOOK_SECRET: "whsec_x",
};

describe("validerEnv (#171)", () => {
  it("accepte la configuration minimale", () => {
    expect(validerEnv(base)).toMatchObject(base);
  });

  it.each(["sk_live_secret", "rk_test_secret", "pk_test_secret"])("refuse la clé Stripe %s sans l'afficher", (cle) => {
    const essai = () => validerEnv({ ...base, STRIPE_SECRET_KEY: cle });
    expect(essai).toThrow(/STRIPE_SECRET_KEY/);
    expect(essai).not.toThrow(new RegExp(cle));
  });

  it("nomme toutes les variables obligatoires absentes", () => {
    expect(() => validerEnv({})).toThrow(/DATABASE_URL[\s\S]*STRIPE_SECRET_KEY[\s\S]*STRIPE_WEBHOOK_SECRET/);
  });

  it("une valeur d'exemple compte comme absente", () => {
    expect(validerEnv({ ...base, RESEND_API_KEY: "re_...", STRIPE_PRICE_AMIS: "price_..." })).toMatchObject({
      RESEND_API_KEY: undefined,
      STRIPE_PRICE_AMIS: undefined,
    });
    expect(() => validerEnv({ ...base, STRIPE_WEBHOOK_SECRET: "whsec_..." })).toThrow(/STRIPE_WEBHOOK_SECRET/);
  });

  it("valide l'adresse du site et le seuil de taxes", () => {
    expect(validerEnv({ ...base, NEXT_PUBLIC_APP_URL: "http://localhost:3000", SEUIL_TAXES_CENTS: "0" })).toMatchObject({
      NEXT_PUBLIC_APP_URL: "http://localhost:3000",
      SEUIL_TAXES_CENTS: "0",
    });
    expect(() => validerEnv({ ...base, NEXT_PUBLIC_APP_URL: "localhost" })).toThrow(/NEXT_PUBLIC_APP_URL/);
    expect(() => validerEnv({ ...base, SEUIL_TAXES_CENTS: "-1" })).toThrow(/SEUIL_TAXES_CENTS/);
  });
});

describe("validerVariable", () => {
  it("ne vérifie que la variable demandée", () => {
    expect(validerVariable("STRIPE_SECRET_KEY", { STRIPE_SECRET_KEY: "sk_test_x" })).toBe("sk_test_x");
    expect(validerVariable("RESEND_API_KEY", {})).toBeUndefined();
    expect(() => validerVariable("STRIPE_SECRET_KEY", {})).toThrow(/STRIPE_SECRET_KEY : variable absente/);
  });
});
