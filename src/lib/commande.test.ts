import { describe, expect, it } from "vitest";
import {
  construireCommande,
  DUREE_RESERVATION_MS,
  estAdresseLivrable,
  type AdresseLivraison,
  type ProduitCommande,
} from "./commande";

const adresse: AdresseLivraison = {
  id: "adr1",
  prenom: "Marie",
  nom: "Tremblay",
  telephone: null,
  ligne1: "12 rue des Abeilles",
  ligne2: null,
  ville: "Lebel-sur-Quévillon",
  codePostal: "J0Y 1X0",
};

const miel: ProduitCommande = {
  id: "p1",
  nom: "Miel brut",
  format: "500 g",
  saison: "ETE",
  annee: 2026,
  statutTaxe: "TAXABLE",
  prixEnCents: 800,
};
const cire: ProduitCommande = { ...miel, id: "p2", nom: "Cire", statutTaxe: "NON_TAXABLE", prixEnCents: 2000 };

const SEUIL = 3_000_000;
const AU_DELA_DU_SEUIL = SEUIL; // ventes déjà au seuil : toute commande le dépasse
const maintenant = new Date("2026-12-07T15:00:00Z");

function construire(lignes: { produit: ProduitCommande; quantite: number }[], ventesAnneeEnCents = AU_DELA_DU_SEUIL) {
  return construireCommande({ utilisateurId: "u1", lignes, adresse, ventesAnneeEnCents, maintenant });
}

describe("construireCommande", () => {
  it("produit taxable à 8,00 $ : TPS 0,40 $, TVQ 0,80 $, total 9,20 $ (US-03)", () => {
    const commande = construire([{ produit: miel, quantite: 1 }]);
    expect(commande).toMatchObject({ sousTotalEnCents: 800, tpsEnCents: 40, tvqEnCents: 80, totalEnCents: 920 });
  });

  it("produit non taxable à 20,00 $ : aucune taxe (RM-16)", () => {
    const commande = construire([{ produit: cire, quantite: 1 }]);
    expect(commande).toMatchObject({ tpsEnCents: 0, tvqEnCents: 0, totalEnCents: 2000 });
  });

  it("totaux = somme des lignes, taxes enregistrées par ligne (RM-13)", () => {
    const commande = construire([
      { produit: miel, quantite: 2 },
      { produit: cire, quantite: 1 },
    ]);
    const lignes = commande.lignes?.create as { tpsEnCents: number; tvqEnCents: number }[];
    expect(lignes.map((l) => [l.tpsEnCents, l.tvqEnCents])).toEqual([
      [80, 160],
      [0, 0],
    ]);
    expect(commande).toMatchObject({ sousTotalEnCents: 3600, tpsEnCents: 80, tvqEnCents: 160, totalEnCents: 3840 });
  });

  it("seuil de RM-17 : 30 000,00 $ exactement → pas de taxes; 30 000,01 $ → taxes", () => {
    const auSeuil = construire([{ produit: miel, quantite: 1 }], SEUIL - 800);
    expect(auSeuil).toMatchObject({ tpsEnCents: 0, tvqEnCents: 0, totalEnCents: 800 });

    const unCentDePlus = construire([{ produit: miel, quantite: 1 }], SEUIL - 800 + 1);
    expect(unCentDePlus).toMatchObject({ tpsEnCents: 40, tvqEnCents: 80, totalEnCents: 920 });
  });

  it("copie le produit dans la ligne (RM-07) et l'adresse dans la commande", () => {
    const commande = construire([{ produit: miel, quantite: 3 }]);
    expect(commande.lignes?.create).toEqual([
      expect.objectContaining({
        produitId: "p1",
        quantite: 3,
        prixUnitaireEnCents: 800,
        nomProduit: "Miel brut",
        formatProduit: "500 g",
        saison: "ETE",
        annee: 2026,
        statutTaxe: "TAXABLE",
      }),
    ]);
    expect(commande).toMatchObject({
      statut: "EN_ATTENTE",
      adresseId: "adr1",
      livraisonNom: "Marie Tremblay",
      livraisonTelephone: null,
      livraisonLigne1: "12 rue des Abeilles",
      livraisonVille: "Lebel-sur-Quévillon",
      livraisonCodePostal: "J0Y 1X0",
    });
  });

  it("réserve 30 minutes (RM-02)", () => {
    const commande = construire([{ produit: miel, quantite: 1 }]);
    expect(commande.expireLe).toEqual(new Date(maintenant.getTime() + DUREE_RESERVATION_MS));
    expect(DUREE_RESERVATION_MS).toBe(30 * 60 * 1000);
  });

  it("refuse une commande sans ligne", () => {
    expect(() => construire([])).toThrow(RangeError);
  });
});

describe("estAdresseLivrable (RM-03)", () => {
  it("accepte Lebel-sur-Quévillon, J0Y 1X0, peu importe la casse et les espaces", () => {
    expect(estAdresseLivrable(adresse)).toBe(true);
    expect(estAdresseLivrable({ ville: "lebel sur quevillon", codePostal: "j0y1x0" })).toBe(true);
  });

  it("refuse une autre ville ou un autre code postal", () => {
    expect(estAdresseLivrable({ ville: "Montréal", codePostal: "J0Y 1X0" })).toBe(false);
    expect(estAdresseLivrable({ ville: "Lebel-sur-Quévillon", codePostal: "H2X 1Y4" })).toBe(false);
  });
});
