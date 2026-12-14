// Construction d'une commande à partir du panier (US-02, #59).
// Module PUR (pas de « server-only », pas d'accès à la BD) : testé par Vitest et utilisé par
// la server action creerCommande (src/lib/actions/commande.ts), qui lit et verrouille les données.

import type { Prisma, Produit } from "@prisma/client";
import { CODE_POSTAL_LIVRAISON, estVilleDeLivraison, normaliserCodePostal } from "@/lib/validation/adresse";
import { calculerTotaux, doitPercevoirTaxes } from "./taxes";

// Les produits d'une commande en attente sont réservés 30 minutes (RM-02)
export const DUREE_RESERVATION_MS = 30 * 60 * 1000;

export const MESSAGE_PANIER_VIDE = "Votre panier est vide.";
export const MESSAGE_ADRESSE_INTROUVABLE = "Cette adresse est introuvable.";

// Champs du produit copiés dans la ligne de commande (RM-07), relus dans la BD (RM-12)
export type ProduitCommande = Pick<
  Produit,
  "id" | "nom" | "format" | "saison" | "annee" | "statutTaxe" | "prixEnCents"
>;
export type LigneACommander = { produit: ProduitCommande; quantite: number };

export type AdresseLivraison = {
  id: string;
  prenom: string;
  nom: string;
  telephone: string | null;
  ligne1: string;
  ligne2: string | null;
  ville: string;
  codePostal: string;
};

// RM-03, revalidé à la commande : l'adresse a pu être enregistrée avant une correction de la règle.
export function estAdresseLivrable(adresse: Pick<AdresseLivraison, "ville" | "codePostal">): boolean {
  return (
    estVilleDeLivraison(adresse.ville) && normaliserCodePostal(adresse.codePostal) === CODE_POSTAL_LIVRAISON
  );
}

// Données de Prisma pour créer la commande EN_ATTENTE avec ses lignes :
// - lignes : copie du produit au moment de l'achat (RM-07), taxes et rabais par ligne (RM-13, RM-16);
// - seuil de 30 000 $ (RM-17) : même calcul que le récapitulatif du panier (calculerTotauxAvecSeuil),
//   donc le montant payé est celui qui était affiché;
// - adresse : copiée dans la commande (livraisonNom = destinataire de l'adresse, RM-07);
// - expireLe : fin de la réservation de 30 minutes (RM-02);
// - code promo (US-19, #101) : déjà revalidé par creerCommande; son pourcentage s'applique à chaque
//   ligne avant les taxes, et le seuil de RM-17 se compare au montant après rabais.
export function construireCommande(params: {
  utilisateurId: string;
  lignes: LigneACommander[];
  adresse: AdresseLivraison;
  ventesAnneeEnCents: number;
  codePromo?: { id: string; pourcentage: number } | null;
  maintenant?: Date;
}): Prisma.CommandeUncheckedCreateInput {
  const { utilisateurId, lignes, adresse, ventesAnneeEnCents, codePromo, maintenant = new Date() } = params;
  const pourcentageRabais = codePromo?.pourcentage ?? 0;
  if (lignes.length === 0) throw new RangeError("Une commande doit contenir au moins une ligne.");

  const aCalculer = lignes.map(({ produit, quantite }) => ({
    prixUnitaireEnCents: produit.prixEnCents,
    quantite,
    statutTaxe: produit.statutTaxe,
  }));
  const { totaux: avantSeuil } = calculerTotaux(aCalculer, { pourcentageRabais, percevoirTaxes: false });
  const percevoirTaxes = doitPercevoirTaxes({
    ventesAnneeEnCents,
    commandeEnCents: avantSeuil.sousTotalEnCents - avantSeuil.rabaisEnCents,
  });
  const { lignes: calculees, totaux } = calculerTotaux(aCalculer, { pourcentageRabais, percevoirTaxes });

  return {
    utilisateurId,
    adresseId: adresse.id,
    codePromoId: codePromo?.id ?? null,
    statut: "EN_ATTENTE",
    livraisonNom: `${adresse.prenom} ${adresse.nom}`,
    livraisonTelephone: adresse.telephone,
    livraisonLigne1: adresse.ligne1,
    livraisonLigne2: adresse.ligne2,
    livraisonVille: adresse.ville,
    livraisonCodePostal: adresse.codePostal,
    sousTotalEnCents: totaux.sousTotalEnCents,
    rabaisEnCents: totaux.rabaisEnCents,
    tpsEnCents: totaux.tpsEnCents,
    tvqEnCents: totaux.tvqEnCents,
    totalEnCents: totaux.totalEnCents,
    expireLe: new Date(maintenant.getTime() + DUREE_RESERVATION_MS),
    lignes: {
      create: lignes.map(({ produit, quantite }, i) => ({
        produitId: produit.id,
        quantite,
        prixUnitaireEnCents: produit.prixEnCents,
        nomProduit: produit.nom,
        formatProduit: produit.format,
        saison: produit.saison,
        annee: produit.annee,
        statutTaxe: produit.statutTaxe,
        rabaisEnCents: calculees[i].rabaisEnCents,
        tpsEnCents: calculees[i].tpsEnCents,
        tvqEnCents: calculees[i].tvqEnCents,
      })),
    },
  };
}

// Message quand le stock ne suffit plus au moment de payer (US-02, critère 2 : deux clients
// paient le dernier exemplaire en même temps, un seul l'obtient).
export function messageStockInsuffisant(nomProduit: string | null): string {
  return nomProduit
    ? `Produit épuisé, désolé : il ne reste plus assez de « ${nomProduit} » pour votre commande.`
    : "Produit épuisé, désolé : un produit de votre panier n'est plus offert.";
}
