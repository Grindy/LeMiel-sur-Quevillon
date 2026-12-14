import { describe, expect, it } from "vitest";
import { schemaRetourAnnule, schemaRetourSucces } from "@/lib/validation/paiement";

describe("schemaRetourSucces (#182)", () => {
  it("accepte un identifiant de session Checkout", () => {
    expect(schemaRetourSucces.safeParse({ session_id: "cs_test_a1B2c3" }).success).toBe(true);
  });

  it.each([undefined, "", "abc", "cs_test_", "cs_test_a'; DROP", "{CHECKOUT_SESSION_ID}", ["cs_test_a", "cs_test_b"], `cs_test_${"a".repeat(300)}`])(
    "refuse %o",
    (session_id) => {
      expect(schemaRetourSucces.safeParse({ session_id }).success).toBe(false);
    },
  );
});

describe("schemaRetourAnnule (#182)", () => {
  it("convertit le numéro de commande en nombre", () => {
    expect(schemaRetourAnnule.parse({ commande: "12" })).toEqual({ commande: 12 });
  });

  it.each([undefined, "", "0", "-1", "1.5", "1e3", "12abc", "9999999999", ["1", "2"]])("refuse %o", (commande) => {
    expect(schemaRetourAnnule.safeParse({ commande }).success).toBe(false);
  });
});
