"use client";

import type { Adresse } from "@prisma/client";
import { useState, useTransition } from "react";
import { ajouterAdresse } from "@/lib/actions/adresses";
import { creerCommande, type ResultatCommande } from "@/lib/actions/commande";
import BoiteMessages from "../components/BoiteMessages";
import ChampsAdresse from "../components/ChampsAdresse";
import Formulaire from "../components/Formulaire";

const NOUVELLE = "nouvelle";

// Section du panier pour un utilisateur connecté (encadrée en bleu sur la maquette, sans bordure à l'écran) : choix de l'adresse,
// ajout d'une adresse et bouton de paiement.
export default function LivraisonEtPaiement({ adresses }: { adresses: Adresse[] }) {
  // L'adresse par défaut est la première de la liste (listerAdresses) : elle est présélectionnée (#57).
  // Sans adresse enregistrée, le formulaire d'ajout est affiché par défaut (post-it de la maquette).
  const [choix, setChoix] = useState(adresses[0]?.id ?? NOUVELLE);

  // Après l'ajout d'une adresse, la liste reçue du serveur contient une nouvelle adresse :
  // on la sélectionne (état ajusté pendant le rendu, sans useEffect)
  const [idsConnus, setIdsConnus] = useState(adresses.map((a) => a.id).join());
  const idsActuels = adresses.map((a) => a.id).join();
  if (idsActuels !== idsConnus) {
    setIdsConnus(idsActuels);
    const anciens = new Set(idsConnus.split(","));
    const nouvelle = adresses.find((a) => !anciens.has(a.id));
    if (nouvelle && choix === NOUVELLE) setChoix(nouvelle.id);
    // L'adresse choisie a été supprimée ailleurs : revenir à l'adresse par défaut
    else if (choix !== NOUVELLE && !adresses.some((a) => a.id === choix)) setChoix(adresses[0]?.id ?? NOUVELLE);
  }
  const adresseChoisie = adresses.find((a) => a.id === choix);

  // « Payer ma commande » : crée la commande, réserve le stock (#59) et la session Stripe Checkout,
  // puis envoie le navigateur sur la page de paiement de Stripe (#60). En cas de refus (stock,
  // adresse, Stripe), le message reste affiché sous le bouton.
  const [resultat, setResultat] = useState<ResultatCommande | null>(null);
  const [enCours, demarrer] = useTransition();
  function payer() {
    if (!adresseChoisie) return;
    demarrer(async () => {
      const reponse = await creerCommande(adresseChoisie.id);
      setResultat(reponse);
      // Page hébergée par Stripe (ENF-02) : navigation complète, hors du routeur de Next
      if (reponse.ok) window.location.assign(reponse.urlPaiement);
    });
  }

  return (
    <div className="livraison">
      <div className="carte-blanche">
        <label className="titre-section" htmlFor="choix-adresse">
          Adresse enregistrée :
        </label>
        <select id="choix-adresse" value={choix} onChange={(e) => setChoix(e.target.value)}>
          {adresses.map((a) => (
            <option key={a.id} value={a.id}>
              {a.prenom} {a.nom}, {a.ligne1}, {a.ville}
            </option>
          ))}
          <option value={NOUVELLE}>
            {adresses.length === 0 ? "Aucune adresse enregistrée" : "Ajouter une adresse…"}
          </option>
        </select>

        {adresseChoisie && (
          <address>
            {adresseChoisie.prenom} {adresseChoisie.nom}
            <br />
            {adresseChoisie.ligne1}
            <br />
            {adresseChoisie.ville}
            <br />
            {adresseChoisie.codePostal}, Québec
          </address>
        )}
      </div>

      <div className="livraison-paiement">
        {/* Désactivé tant qu'il n'y a pas d'adresse valide */}
        <button
          type="button"
          className="btn-payer"
          onClick={payer}
          disabled={!adresseChoisie || enCours}
          aria-busy={enCours}
        >
          Payer ma commande
        </button>
        <p className="petit-texte">Paiement sécurisé par Stripe</p>
      </div>

      {resultat && (
        <div className="livraison-message">
          <BoiteMessages etat={resultat} />
        </div>
      )}

      {/* Visible seulement si on choisit d'ajouter une adresse ou s'il n'y en a aucune.
          Prend toute la largeur de l'encadré pour que les champs aient de la place. */}
      {choix === NOUVELLE && (
        <div className="carte-blanche livraison-ajout">
          <h3 className="titre-section">Ajouter une adresse :</h3>
          <Formulaire action={ajouterAdresse} className="formulaire-simple">
            <ChampsAdresse />
            <button type="submit" className="btn-action">
              Enregistrer l&apos;adresse
            </button>
          </Formulaire>
        </div>
      )}
    </div>
  );
}
