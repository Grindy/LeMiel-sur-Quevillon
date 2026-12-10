"use client";

import { useState, useTransition } from "react";
import { appliquerCodePromo, retirerCodePromo } from "@/lib/actions/codes-promo";
import type { EtatAction } from "@/lib/actions/etat";
import type { CodePanier } from "@/lib/services/codes-promo";
import { MESSAGE_CODE_CONNEXION } from "@/lib/code-promo";
import BoiteMessages from "../components/BoiteMessages";
import Formulaire from "../components/Formulaire";

// « Vous avez un code promo? » (US-19, maquette 11.6) :
// - invité : invitation à se connecter (un code peut être réservé aux Amis du Rûcher, RM-06);
// - aucun code : champ et bouton « Appliquer », messages sous le bouton;
// - code appliqué : son rabais, ou son message s'il n'est plus valide (expiré, épuisé, désactivé,
//   statut d'Ami perdu), avec « Retirer le code » pour en appliquer un autre ou payer sans rabais.
export default function CodePromoPanier({ connecte, codePanier }: { connecte: boolean; codePanier: CodePanier }) {
  const [erreur, setErreur] = useState<EtatAction>(null);
  const [enCours, demarrer] = useTransition();

  if (!connecte) {
    return (
      <div className="bloc-ambre code-promo">
        <p>Vous avez un code promo? {MESSAGE_CODE_CONNEXION}</p>
      </div>
    );
  }

  if (!codePanier) {
    return (
      <div className="bloc-ambre code-promo">
        <Formulaire action={appliquerCodePromo} className="formulaire-simple">
          <label className="champ">
            Vous avez un code promo?
            <input name="code" autoComplete="off" autoCapitalize="characters" maxLength={30} required />
          </label>
          <button type="submit" className="btn-action">
            Appliquer
          </button>
        </Formulaire>
      </div>
    );
  }

  function retirer() {
    demarrer(async () => {
      const resultat = await retirerCodePromo();
      setErreur(resultat?.ok ? null : resultat);
    });
  }

  const { code, resultat } = codePanier;
  return (
    <div className="bloc-ambre code-promo">
      {resultat.succes ? (
        <p>
          Code <strong>{code}</strong> appliqué : rabais de {resultat.pourcentage} % sur vos produits.
        </p>
      ) : (
        <p role="alert">
          Code <strong>{code}</strong> : {resultat.message} Aucun rabais n&apos;est appliqué.
        </p>
      )}
      <button type="button" className="btn-action" onClick={retirer} disabled={enCours}>
        Retirer le code
      </button>
      <BoiteMessages etat={erreur} />
    </div>
  );
}
