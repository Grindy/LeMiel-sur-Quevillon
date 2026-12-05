"use client";

import { Plus, ShoppingCart } from "lucide-react";
import { ajouterAuPanier } from "@/lib/actions/panier";
import Formulaire from "./Formulaire";
import SelecteurQuantite from "./SelecteurQuantite";

type AjoutPanierProps = {
  produitId: string;
  nomProduit: string;
  stock: number;
  epuise: boolean;
};

// Bas d'une card du catalogue : quantité + bouton rond « +🛒 » (désactivés si épuisé, RM-11)
export default function AjoutPanier({ produitId, nomProduit, stock, epuise }: AjoutPanierProps) {
  return (
    <Formulaire action={ajouterAuPanier} className="ajout-panier">
      <input type="hidden" name="produitId" value={produitId} />
      <SelecteurQuantite
        etiquette={`Quantité de ${nomProduit}`}
        max={Math.max(1, stock)}
        desactive={epuise}
      />
      <button
        type="submit"
        className="btn-ajout-panier"
        disabled={epuise}
        aria-label={`Ajouter ${nomProduit} au panier`}
      >
        <Plus aria-hidden="true" strokeWidth={3} />
        <ShoppingCart aria-hidden="true" />
      </button>
    </Formulaire>
  );
}
