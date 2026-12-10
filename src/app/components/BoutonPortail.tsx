"use client";

import { useState, useTransition } from "react";
import { gererAbonnement, type ResultatAbonnement } from "@/lib/actions/abonnement";
import type { PageRetourPortail } from "@/lib/portail";
import BoiteMessages from "./BoiteMessages";

// « Gérer mon abonnement » (US-12, #81) : ouvre le portail client de Stripe (changer sa carte,
// annuler, voir ses factures). pageRetour : page où le client revient en quittant le portail.
export default function BoutonPortail({ pageRetour }: { pageRetour: PageRetourPortail }) {
  const [resultat, setResultat] = useState<ResultatAbonnement | null>(null);
  const [enCours, demarrer] = useTransition();

  function ouvrirPortail() {
    demarrer(async () => {
      const reponse = await gererAbonnement(pageRetour);
      setResultat(reponse);
      // Page hébergée par Stripe : navigation complète, hors du routeur de Next
      if (reponse.ok) window.location.assign(reponse.urlPaiement);
    });
  }

  return (
    <div className="bouton-portail">
      <button type="button" className="btn-action" onClick={ouvrirPortail} disabled={enCours}>
        Gérer mon abonnement
      </button>
      {resultat && <BoiteMessages etat={resultat} />}
    </div>
  );
}
