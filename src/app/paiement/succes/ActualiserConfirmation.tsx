"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

const DELAI_MS = 3000;
const ESSAIS_MAX = 20; // une minute

// Relit la page tant que le webhook n'a pas confirmé le paiement : « en attente de confirmation »
// devient « confirmée » sans que le client recharge. Rendu seulement pendant l'attente.
export default function ActualiserConfirmation() {
  const router = useRouter();

  useEffect(() => {
    let essais = 0;
    const minuterie = setInterval(() => {
      essais += 1;
      router.refresh();
      if (essais >= ESSAIS_MAX) clearInterval(minuterie);
    }, DELAI_MS);
    return () => clearInterval(minuterie);
  }, [router]);

  return null;
}
