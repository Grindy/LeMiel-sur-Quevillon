import { describe, expect, it } from "vitest";
import {
  adressesRetourCheckout,
  DUREE_SESSION_CHECKOUT_S,
  expirationSessionCheckout,
  lignesCheckout,
  type LigneCheckout,
  MONTANT_MINIMUM_CHECKOUT_CENTS,
  sousMontantMinimum,
} from "./checkout";
import { calculerTotaux, type LigneACalculer } from "./taxes";

// Commande comme construireCommande la copie : lignes et totaux calculés par taxes.ts
function commande(lignes: (LigneACalculer & { nom: string })[], options: Parameters<typeof calculerTotaux>[1] = {}) {
  const { lignes: calculees, totaux } = calculerTotaux(lignes, options);
  return {
    tpsEnCents: totaux.tpsEnCents,
    tvqEnCents: totaux.tvqEnCents,
    totalEnCents: totaux.totalEnCents,
    lignes: lignes.map((l, i) => ({
      nomProduit: l.nom,
      formatProduit: "500 g",
      quantite: l.quantite,
      prixUnitaireEnCents: l.prixUnitaireEnCents,
      rabaisEnCents: calculees[i].rabaisEnCents,
    })),
  };
}

const somme = (lignes: LigneCheckout[]) => lignes.reduce((t, l) => t + l.price_data.unit_amount * l.quantity, 0);

const miel = { nom: "Miel brut", prixUnitaireEnCents: 800, quantite: 3, statutTaxe: "NON_TAXABLE" as const };
const bougie = { nom: "Bougie", prixUnitaireEnCents: 1350, quantite: 1, statutTaxe: "TAXABLE" as const };

describe("lignesCheckout", () => {
  it("envoie une ligne par produit, en CAD, avec la quantité et le prix copiés (sans taxes sous le seuil)", () => {
    const c = commande([miel, bougie], { percevoirTaxes: false });
    const lignes = lignesCheckout(c);
    expect(lignes).toEqual([
      { quantity: 3, price_data: { currency: "cad", unit_amount: 800, product_data: { name: "Miel brut", description: "500 g" } } },
      { quantity: 1, price_data: { currency: "cad", unit_amount: 1350, product_data: { name: "Bougie", description: "500 g" } } },
    ]);
    expect(somme(lignes)).toBe(3750);
  });

  it("ajoute TPS et TVQ en lignes séparées au-dessus du seuil : le total chez Stripe est identique", () => {
    const c = commande([miel, bougie]); // bougie taxable : TPS 68 ¢ (67,5 arrondi), TVQ 135 ¢
    const lignes = lignesCheckout(c);
    expect(lignes.map((l) => [l.price_data.product_data.name, l.price_data.unit_amount])).toEqual([
      ["Miel brut", 800],
      ["Bougie", 1350],
      ["TPS (5 %)", 68],
      ["TVQ (9,975 %)", 135],
    ]);
    expect(somme(lignes)).toBe(c.totalEnCents);
  });

  it("n'ajoute pas de ligne de taxe à 0 $ (produits d'épicerie, RM-16)", () => {
    const lignes = lignesCheckout(commande([miel]));
    expect(lignes).toHaveLength(1);
  });

  it("envoie une ligne avec rabais en quantité 1, au montant après rabais", () => {
    // 7 × 3,33 $ = 23,31 $; rabais de 15 % = 3,4965 → 3,50 $; Stripe reçoit 19,81 $ × 1
    const c = commande([{ ...miel, prixUnitaireEnCents: 333, quantite: 7 }], { pourcentageRabais: 15 });
    const [ligne] = lignesCheckout(c);
    expect(ligne.quantity).toBe(1);
    expect(ligne.price_data.product_data.name).toBe("Miel brut × 7");
    expect(ligne.price_data.unit_amount).toBe(c.totalEnCents);
  });

  it("garde le total identique pour toutes les combinaisons de prix, quantités, rabais et taxes", () => {
    for (const prix of [1, 99, 333, 1350, 2999]) {
      for (const quantite of [1, 2, 7]) {
        for (const pourcentageRabais of [0, 10, 15, 33]) {
          const c = commande([{ ...bougie, prixUnitaireEnCents: prix, quantite }, miel], { pourcentageRabais });
          expect(somme(lignesCheckout(c))).toBe(c.totalEnCents);
        }
      }
    }
  });

  it("refuse d'envoyer une session dont la somme diffère du total de la commande", () => {
    const c = { ...commande([miel]), totalEnCents: 1 };
    expect(() => lignesCheckout(c)).toThrow(/différent du total/);
  });
});

describe("expirationSessionCheckout", () => {
  it("expire 31 minutes après maintenant (minimum de Stripe : 30 minutes), en secondes", () => {
    const maintenant = new Date("2026-12-08T15:00:00.400Z");
    const attendu = Math.ceil(maintenant.getTime() / 1000) + 31 * 60;
    expect(expirationSessionCheckout(maintenant)).toBe(attendu);
    expect(DUREE_SESSION_CHECKOUT_S).toBeGreaterThanOrEqual(30 * 60);
  });
});

describe("adressesRetourCheckout", () => {
  it("revient au panier avec l'identifiant de session au succès, et le numéro de commande sinon", () => {
    expect(adressesRetourCheckout("http://localhost:3000/", 12)).toEqual({
      success_url: "http://localhost:3000/panier?paiement=succes&session_id={CHECKOUT_SESSION_ID}",
      cancel_url: "http://localhost:3000/panier?paiement=abandon&commande=12",
    });
  });
});

describe("montant minimal de Stripe (revue #164)", () => {
  it("refuse un total de 0 $ (code promo de 100 %)", () => {
    expect(sousMontantMinimum(0)).toBe(true);
  });

  it("refuse un total sous 0,50 $", () => {
    expect(sousMontantMinimum(MONTANT_MINIMUM_CHECKOUT_CENTS - 1)).toBe(true);
  });

  it("accepte un total de 0,50 $ ou plus", () => {
    expect(sousMontantMinimum(MONTANT_MINIMUM_CHECKOUT_CENTS)).toBe(false);
    expect(sousMontantMinimum(1299)).toBe(false);
  });
});
