"use client";

import { X } from "lucide-react";
import { useState, useTransition } from "react";
import { changerQuantite, retirerDuPanier } from "@/lib/actions/panier";
import type { EtatAction } from "@/lib/actions/etat";
import BoiteMessages from "../components/BoiteMessages";
import SelecteurQuantite from "../components/SelecteurQuantite";

type QuantitePanierProps = {
  produitId: string;
  nomProduit: string;
  quantite: number;
  stock: number;
};

// Sélecteur d'une ligne du panier et bouton ✕ (#53). Chaque changement appelle l'action, qui vérifie
// le stock (#54); la page est ensuite rafraîchie par revalidatePath. Seules les erreurs sont affichées.
// La page donne une key avec la quantité : le sélecteur repart de la quantité enregistrée.
// Après un refus, la page n'est pas rafraîchie : la clé « refus » remonte le sélecteur pour qu'il
// revienne à la quantité enregistrée au lieu de garder la quantité refusée.
export default function QuantitePanier({ produitId, nomProduit, quantite, stock }: QuantitePanierProps) {
  const [erreur, setErreur] = useState<EtatAction>(null);
  const [refus, setRefus] = useState(0);
  const [enCours, demarrer] = useTransition();

  function executer(action: () => Promise<EtatAction>) {
    demarrer(async () => {
      const resultat = await action();
      setErreur(resultat?.ok ? null : resultat);
      if (!resultat?.ok) setRefus((n) => n + 1);
    });
  }

  return (
    <div className="quantite-panier" aria-busy={enCours}>
      <SelecteurQuantite
        key={refus}
        etiquette={`Quantité de ${nomProduit}`}
        valeurInitiale={quantite}
        max={Math.max(quantite, stock)}
        desactive={enCours}
        onChange={(nouvelle) => executer(() => changerQuantite(produitId, nouvelle))}
      />
      <button
        type="button"
        className="btn-icone btn-icone-supprimer"
        onClick={() => executer(() => retirerDuPanier(produitId))}
        disabled={enCours}
        aria-label={`Retirer ${nomProduit} du panier`}
        title="Retirer du panier"
      >
        <X aria-hidden="true" />
      </button>
      <BoiteMessages etat={erreur} />
    </div>
  );
}
