import { describe, expect, it } from "vitest";
import {
  adresseListe,
  COMMANDES_PAR_PAGE,
  libelleStatutAdmin,
  lireFiltresCommandesAdmin,
  pagination,
} from "./commandes-admin";

describe("lireFiltresCommandesAdmin", () => {
  it("sans paramètre : toutes les commandes, page 1", () => {
    expect(lireFiltresCommandesAdmin({})).toEqual({ statut: null, page: 1 });
  });

  it("lit un statut et une page valides", () => {
    expect(lireFiltresCommandesAdmin({ statut: "PAYEE", page: "3" })).toEqual({ statut: "PAYEE", page: 3 });
    expect(lireFiltresCommandesAdmin({ statut: "REMBOURSEE" }).statut).toBe("REMBOURSEE");
  });

  it("ignore un statut inconnu ou en minuscules", () => {
    expect(lireFiltresCommandesAdmin({ statut: "LIVREE" }).statut).toBeNull();
    expect(lireFiltresCommandesAdmin({ statut: "payee" }).statut).toBeNull();
  });

  it("ignore un paramètre répété (tableau)", () => {
    expect(lireFiltresCommandesAdmin({ statut: ["PAYEE", "ANNULEE"], page: ["2", "3"] })).toEqual({
      statut: null,
      page: 1,
    });
  });

  it("refuse une page qui n'est pas un entier positif écrit en chiffres", () => {
    for (const page of ["0", "-1", "1.5", "1e3", "abc", "2abc", "", " 2", "1234567"]) {
      expect(lireFiltresCommandesAdmin({ page }).page, page).toBe(1);
    }
  });

  it("garde le statut valide quand la page est invalide", () => {
    expect(lireFiltresCommandesAdmin({ statut: "ANNULEE", page: "x" })).toEqual({ statut: "ANNULEE", page: 1 });
  });
});

describe("pagination", () => {
  it("aucune commande : une seule page vide", () => {
    expect(pagination(0, 1)).toEqual({ pageCourante: 1, nombrePages: 1, sauter: 0 });
  });

  it("valeurs limites autour d'une page pleine", () => {
    expect(pagination(COMMANDES_PAR_PAGE, 1).nombrePages).toBe(1);
    expect(pagination(COMMANDES_PAR_PAGE + 1, 1).nombrePages).toBe(2);
  });

  it("calcule le nombre de commandes à sauter", () => {
    expect(pagination(120, 3)).toEqual({ pageCourante: 3, nombrePages: 3, sauter: 2 * COMMANDES_PAR_PAGE });
  });

  it("une page trop grande montre la dernière", () => {
    expect(pagination(120, 99)).toEqual({ pageCourante: 3, nombrePages: 3, sauter: 2 * COMMANDES_PAR_PAGE });
  });
});

describe("libelleStatutAdmin", () => {
  const maintenant = new Date("2026-12-14T15:00:00Z");

  it("en attente, réservation encore valide", () => {
    const expireLe = new Date("2026-12-14T15:00:01Z");
    expect(libelleStatutAdmin({ statut: "EN_ATTENTE", expireLe }, maintenant)).toBe("En attente de paiement");
  });

  it("en attente, réservation finie à la seconde près", () => {
    expect(libelleStatutAdmin({ statut: "EN_ATTENTE", expireLe: maintenant }, maintenant)).toBe(
      "En attente — réservation expirée",
    );
  });

  it("les autres statuts gardent le libellé du client, même après la fin de la réservation", () => {
    const expireLe = new Date("2026-12-01T00:00:00Z");
    expect(libelleStatutAdmin({ statut: "PAYEE", expireLe }, maintenant)).toBe("Payée");
    expect(libelleStatutAdmin({ statut: "ANNULEE", expireLe }, maintenant)).toBe("Annulée — paiement non finalisé");
    expect(libelleStatutAdmin({ statut: "REMBOURSEE", expireLe }, maintenant)).toBe("Remboursée");
  });
});

describe("adresseListe", () => {
  it("omet la page 1 et le filtre « toutes »", () => {
    expect(adresseListe({ statut: null, page: 1 })).toBe("/admin/commandes");
  });

  it("garde le filtre d'une page à l'autre", () => {
    expect(adresseListe({ statut: "PAYEE", page: 2 })).toBe("/admin/commandes?statut=PAYEE&page=2");
    expect(adresseListe({ statut: null, page: 2 })).toBe("/admin/commandes?page=2");
  });
});
