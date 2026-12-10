"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { sAbonner, type ResultatAbonnement } from "@/lib/actions/abonnement";
import { MESSAGE_PAIEMENT_A_REGLER } from "@/lib/portail";
import BoiteMessages from "../components/BoiteMessages";
import BoutonPortail from "../components/BoutonPortail";

// Bouton de la maquette 11.1 selon l'état du compte :
// - invité : « Je m'abonne! » mène à la connexion, puis revient ici;
// - client : « Je m'abonne! » crée la session Stripe en mode abonnement (#78) et y envoie le navigateur;
// - Ami du Rûcher : « Gérer mon abonnement » ouvre le portail client de Stripe (#81);
// - abonnement en retard après la grâce ou impayé (abonnementAGerer sans estAbonne) : même bouton,
//   avec un avis, pour changer sa carte (revue #159; « Je m'abonne! » lui serait refusé).
type BoutonAbonnementProps = { connecte: boolean; estAbonne: boolean; abonnementAGerer: boolean };

export default function BoutonAbonnement({ connecte, estAbonne, abonnementAGerer }: BoutonAbonnementProps) {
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

  if (estAbonne || abonnementAGerer) {
    return (
      <>
        {!estAbonne && <p className="boite-messages">{MESSAGE_PAIEMENT_A_REGLER}</p>}
        <div className="rangee-boutons rangee-centree">
          <BoutonPortail pageRetour="/amis-du-rucher" />
        </div>
      </>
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
