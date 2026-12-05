"use client";

import { useState } from "react";

type SelecteurQuantiteProps = {
  nom?: string; // nom du champ caché envoyé avec le formulaire
  valeurInitiale?: number;
  min?: number;
  max?: number;
  desactive?: boolean;
  etiquette: string; // pour les lecteurs d'écran, ex. « Quantité de Miel brut »
  onChange?: (quantite: number) => void;
};

// Sélecteur « − n + » des maquettes (catalogue et panier)
export default function SelecteurQuantite({
  nom = "quantite",
  valeurInitiale = 1,
  min = 1,
  max = 99,
  desactive = false,
  etiquette,
  onChange,
}: SelecteurQuantiteProps) {
  const [quantite, setQuantite] = useState(valeurInitiale);

  function changer(nouvelle: number) {
    const bornee = Math.min(max, Math.max(min, nouvelle));
    setQuantite(bornee);
    onChange?.(bornee);
  }

  return (
    <div className="selecteur-quantite" role="group" aria-label={etiquette}>
      <button
        type="button"
        onClick={() => changer(quantite - 1)}
        disabled={desactive || quantite <= min}
        aria-label="Diminuer"
      >
        −
      </button>
      <output aria-live="polite">{quantite}</output>
      <button
        type="button"
        onClick={() => changer(quantite + 1)}
        disabled={desactive || quantite >= max}
        aria-label="Augmenter"
      >
        +
      </button>
      <input type="hidden" name={nom} value={quantite} />
    </div>
  );
}
