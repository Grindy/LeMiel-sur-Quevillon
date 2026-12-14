import { describe, expect, it } from "vitest";
import { validerCodePromo } from "@/lib/validation/code-promo";
import {
  finDeJourneeQuebec,
  MESSAGE_CODE_EPUISE,
  MESSAGE_CODE_EXPIRE,
  MESSAGE_CODE_INVALIDE,
  MESSAGE_CODE_RESERVE,
  normaliserCode,
  utilisationsDepassees,
  verifierCodePromo,
  type CodeAVerifier,
} from "@/lib/code-promo";
import { calculerTotaux } from "@/lib/taxes";

const MAINTENANT = new Date("2026-12-10T12:00:00Z");

function code(modifs: Partial<CodeAVerifier> = {}): CodeAVerifier {
  return {
    pourcentage: 10,
    expireLe: new Date("2027-06-30T12:00:00Z"),
    utilisationsMax: 100,
    utilisations: 0,
    reserveAmis: false,
    actif: true,
    ...modifs,
  };
}

describe("normaliserCode (US-19)", () => {
  it.each([
    ["AMIS10", "AMIS10"],
    ["  amis10 ", "AMIS10"],
    ["ete-2026", "ETE-2026"],
  ])("%j → %s", (saisie, attendu) => {
    expect(normaliserCode(saisie)).toBe(attendu);
  });

  it.each(["", "AB", "AMIS 10", "-AMIS", "A".repeat(31), "rabais%", undefined, 42])("%j → null", (saisie) => {
    expect(normaliserCode(saisie)).toBeNull();
  });
});

describe("verifierCodePromo (RM-06, RM-10)", () => {
  const client = { estAmi: false, maintenant: MAINTENANT };
  const ami = { estAmi: true, maintenant: MAINTENANT };

  it("code valide → pourcentage", () => {
    expect(verifierCodePromo(code(), client)).toEqual({ succes: true, pourcentage: 10 });
  });

  it("code inexistant ou désactivé → « Code invalide. »", () => {
    expect(verifierCodePromo(null, client)).toEqual({ succes: false, message: MESSAGE_CODE_INVALIDE });
    expect(verifierCodePromo(code({ actif: false }), client)).toEqual({ succes: false, message: MESSAGE_CODE_INVALIDE });
  });

  it("code expiré → « Ce code a expiré. »", () => {
    expect(verifierCodePromo(code({ expireLe: new Date("2026-12-01T00:00:00Z") }), client)).toEqual({
      succes: false,
      message: MESSAGE_CODE_EXPIRE,
    });
    // Expire à l'instant même : déjà expiré
    expect(verifierCodePromo(code({ expireLe: MAINTENANT }), client).succes).toBe(false);
  });

  it("utilisations maximales atteintes → « Ce code n'est plus disponible. »", () => {
    expect(verifierCodePromo(code({ utilisationsMax: 5, utilisations: 5 }), client)).toEqual({
      succes: false,
      message: MESSAGE_CODE_EPUISE,
    });
    expect(verifierCodePromo(code({ utilisationsMax: 5, utilisations: 4 }), client).succes).toBe(true);
  });

  it("les commandes en attente d'autres clients réservent une utilisation", () => {
    expect(verifierCodePromo(code({ utilisationsMax: 5, utilisations: 4 }), { ...client, enCours: 1 }).succes).toBe(false);
  });

  it("sans maximum : illimité", () => {
    expect(verifierCodePromo(code({ utilisationsMax: null, utilisations: 10_000 }), client).succes).toBe(true);
  });

  it("réservé aux Amis : refusé à un client, accepté pour un Ami du Rûcher valide", () => {
    const reserve = code({ reserveAmis: true });
    expect(verifierCodePromo(reserve, client)).toEqual({ succes: false, message: MESSAGE_CODE_RESERVE });
    expect(verifierCodePromo(reserve, ami)).toEqual({ succes: true, pourcentage: 10 });
  });

  it("un code expiré est signalé comme expiré avant d'être réservé aux Amis", () => {
    const resultat = verifierCodePromo(code({ reserveAmis: true, expireLe: new Date("2026-01-01T00:00:00Z") }), client);
    expect(resultat).toEqual({ succes: false, message: MESSAGE_CODE_EXPIRE });
  });
});

describe("rabais du code promo dans le calcul (US-19, #102)", () => {
  it("10 % sur un produit de 20,00 $ taxable : rabais 2,00 $, 18,00 $ avant taxes, total 20,70 $", () => {
    const { totaux } = calculerTotaux([{ prixUnitaireEnCents: 2000, quantite: 1, statutTaxe: "TAXABLE" }], {
      pourcentageRabais: 10,
    });
    expect(totaux.rabaisEnCents).toBe(200);
    expect(totaux.sousTotalEnCents - totaux.rabaisEnCents).toBe(1800);
    expect(totaux.tpsEnCents).toBe(90);
    expect(totaux.tvqEnCents).toBe(180); // 179,55 arrondi
    expect(totaux.totalEnCents).toBe(2070);
  });

  it("10 % sur un produit de 20,00 $ non taxable : rabais 2,00 $, TPS et TVQ à 0, total 18,00 $", () => {
    const { totaux } = calculerTotaux([{ prixUnitaireEnCents: 2000, quantite: 1, statutTaxe: "NON_TAXABLE" }], {
      pourcentageRabais: 10,
    });
    expect(totaux.rabaisEnCents).toBe(200);
    expect(totaux.tpsEnCents).toBe(0);
    expect(totaux.tvqEnCents).toBe(0);
    expect(totaux.totalEnCents).toBe(1800);
  });
});

describe("finDeJourneeQuebec (#99)", () => {
  it("hiver (UTC−5) : 23 h 59 min 59 s à l'heure du Québec", () => {
    expect(finDeJourneeQuebec("2027-01-15")?.toISOString()).toBe("2027-01-16T04:59:59.000Z");
  });

  it("été (UTC−4, heure avancée)", () => {
    expect(finDeJourneeQuebec("2027-07-15")?.toISOString()).toBe("2027-07-16T03:59:59.000Z");
  });

  it.each(["2027-02-30", "2027-13-01", "15/01/2027", ""])("date impossible %j → null", (date) => {
    expect(finDeJourneeQuebec(date)).toBeNull();
  });
});

describe("validerCodePromo (#99)", () => {
  const champs = {
    code: " amis10 ",
    pourcentage: "10",
    expireLe: "2027-06-30",
    utilisationsMax: "100",
    reserveAmis: "on",
  };

  it("champs valides → données normalisées", () => {
    const resultat = validerCodePromo(champs, MAINTENANT);
    expect(resultat).toEqual({
      ok: true,
      donnees: {
        code: "AMIS10",
        pourcentage: 10,
        expireLe: new Date("2027-07-01T03:59:59.000Z"),
        utilisationsMax: 100,
        reserveAmis: true,
      },
    });
  });

  it("utilisations vides → illimité; case non cochée → ouvert à tous", () => {
    const resultat = validerCodePromo({ ...champs, utilisationsMax: "", reserveAmis: null }, MAINTENANT);
    expect(resultat.ok && resultat.donnees.utilisationsMax).toBeNull();
    expect(resultat.ok && resultat.donnees.reserveAmis).toBe(false);
  });

  it("champs invalides → un message par champ", () => {
    const resultat = validerCodePromo(
      { code: "a b", pourcentage: "0", expireLe: "2026-12-01", utilisationsMax: "-3", reserveAmis: null },
      MAINTENANT,
    );
    expect(resultat.ok).toBe(false);
    if (!resultat.ok) {
      expect(Object.keys(resultat.erreurs).sort()).toEqual(["code", "expireLe", "pourcentage", "utilisationsMax"]);
    }
  });

  it.each(["101", "12.5", "abc", ""])("pourcentage %j refusé", (pourcentage) => {
    const resultat = validerCodePromo({ ...champs, pourcentage }, MAINTENANT);
    expect(resultat.ok).toBe(false);
  });
});

describe("utilisations au-delà du maximum (revue #164)", () => {
  it("signale un compteur qui dépasse le maximum", () => {
    expect(utilisationsDepassees({ utilisations: 2, utilisationsMax: 1 })).toBe(true);
  });

  it("ne signale pas un compteur égal au maximum (dernière utilisation normale)", () => {
    expect(utilisationsDepassees({ utilisations: 1, utilisationsMax: 1 })).toBe(false);
  });

  it("ne signale jamais un code illimité", () => {
    expect(utilisationsDepassees({ utilisations: 500, utilisationsMax: null })).toBe(false);
  });
});
