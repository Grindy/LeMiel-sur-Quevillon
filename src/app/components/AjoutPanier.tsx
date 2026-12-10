"use client";

import { Plus, ShoppingCart } from "lucide-react";
import { ajouterAuPanier } from "@/lib/actions/panier";
import { QUANTITE_MAX_LIGNE } from "@/lib/panier";
import Formulaire from "./Formulaire";
import SelecteurQuantite from "./SelecteurQuantite";

type AjoutPanierProps = {
  produitId: string;
  nomProduit: string;
  quantiteRestante: number; // ce que le client peut encore ajouter (quantiteRestanteAAjouter, #140)
  epuise: boolean;
};

export const MESSAGE_TOUT_LE_STOCK = "Vous avez déjà tout le stock disponible dans votre panier.";

// Bas d'une card du catalogue : quantité + bouton rond « +🛒 ». Désactivés si le produit est épuisé
// (RM-11) ou si le client a déjà tout le stock disponible dans son panier (#140). La vérification de
// ajouterAuPanier et son message restent en place (ex. deux onglets).
// Le texte d'aide est visible et placé juste avant les contrôles (pas de title : un bouton désactivé
// ne reçoit pas le focus et certains navigateurs n'affichent pas son infobulle). Le parent
// .boite-image-texte est une colonne : le texte s'affiche au-dessus du formulaire.
export default function AjoutPanier({ produitId, nomProduit, quantiteRestante, epuise }: AjoutPanierProps) {
  const toutDansLePanier = !epuise && quantiteRestante <= 0;
  const desactive = epuise || toutDansLePanier;
  const idAide = `aide-ajout-${produitId}`;

  return (
    <>
      {toutDansLePanier && (
        <p id={idAide} className="ajout-panier-aide">
          {MESSAGE_TOUT_LE_STOCK}
        </p>
      )}
      <Formulaire action={ajouterAuPanier} className="ajout-panier">
        <input type="hidden" name="produitId" value={produitId} />
        {/* key : un nouveau maximum (après un ajout) remet le sélecteur à 1 au lieu de garder
            une quantité devenue trop grande */}
        <SelecteurQuantite
          key={quantiteRestante}
          etiquette={`Quantité de ${nomProduit}`}
          max={Math.min(QUANTITE_MAX_LIGNE, Math.max(1, quantiteRestante))}
          desactive={desactive}
        />
        <button
          type="submit"
          className="btn-ajout-panier"
          disabled={desactive}
          aria-label={`Ajouter ${nomProduit} au panier`}
          aria-describedby={toutDansLePanier ? idAide : undefined}
        >
          <Plus aria-hidden="true" strokeWidth={3} />
          <ShoppingCart aria-hidden="true" />
        </button>
      </Formulaire>
    </>
  );
}
