"use client";

import { changerQuantite } from "@/lib/actions/panier";
import SelecteurQuantite from "../components/SelecteurQuantite";

type QuantitePanierProps = {
  produitId: string;
  nomProduit: string;
  quantite: number;
  stock: number;
};

// Sélecteur d'une ligne du panier : chaque changement appelle l'action (vide pour l'instant)
export default function QuantitePanier({ produitId, nomProduit, quantite, stock }: QuantitePanierProps) {
  return (
    <SelecteurQuantite
      etiquette={`Quantité de ${nomProduit}`}
      valeurInitiale={quantite}
      max={Math.max(quantite, stock)}
      onChange={(nouvelle) => {
        void changerQuantite(produitId, nouvelle);
      }}
    />
  );
}
