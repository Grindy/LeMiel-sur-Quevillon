"use client";

import { useEffect, useRef } from "react";
import { fusionnerPanierInvite } from "@/lib/actions/panier";

// Rendu par le layout quand une personne connectée a encore le témoin du panier d'invité (#120) :
// verse ce panier dans celui du compte, une seule fois. Une server action est nécessaire, car un
// Server Component ne peut pas supprimer un témoin. La réponse de l'action rafraîchit la page : le
// témoin n'existe plus, donc le layout ne rend plus ce composant (rien n'est affiché).
export default function FusionPanier() {
  const lancee = useRef(false); // l'effet est exécuté deux fois en développement (StrictMode)

  useEffect(() => {
    if (lancee.current) return;
    lancee.current = true;
    fusionnerPanierInvite().catch((erreur) => console.warn("Fusion du panier d'invité non confirmée :", erreur));
  }, []);

  return null;
}
