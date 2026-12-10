"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { sAbonner, type ResultatAbonnement } from "@/lib/actions/abonnement";
import BoiteMessages from "../components/BoiteMessages";

// Bouton de la maquette 11.1 selon l'état du compte :
// - invité : « Je m'abonne! » mène à la connexion, puis revient ici;
// - client : « Je m'abonne! » crée la session Stripe en mode abonnement (#78) et y envoie le navigateur;
// - Ami du Rûcher : « Gérer mon abonnement » (portail Stripe, branché par #81).
export default function BoutonAbonnement({ connecte, estAbonne }: { connecte: boolean; estAbonne: boolean }) {
  const [resultat, setResultat] = useState<ResultatAbonnement | null>(null);
  const [enCours, demarrer] = useTransition();

  function abonner() {
    demarrer(async () => {
      const reponse = await sAbonner();
      setResultat(reponse);
      // Page hébergée par Stripe (ENF-02) : navigation complète, hors du routeur de Next
      if (reponse.ok) window.location.assign(reponse.urlPaiement);
    });
  }

  if (!connecte) {
    return (
      <div className="rangee-boutons rangee-centree">
        <Link href="/connexion?redirect_url=/amis-du-rucher" className="btn-action">
          Je m&apos;abonne!
        </Link>
      </div>
    );
  }

  if (estAbonne) {
    // Portail client de Stripe : #81
    return (
      <div className="rangee-boutons rangee-centree">
        <button type="button" className="btn-action">
          Gérer mon abonnement
        </button>
      </div>
    );
  }

  return (
    <>
      <div className="rangee-boutons rangee-centree">
        <button type="button" className="btn-action" onClick={abonner} disabled={enCours}>
          Je m&apos;abonne!
        </button>
      </div>
      {resultat && <BoiteMessages etat={resultat} />}
    </>
  );
}
