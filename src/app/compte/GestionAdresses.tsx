"use client";

import type { Adresse } from "@prisma/client";
import { Settings, Star, X } from "lucide-react";
import type { FormEvent } from "react";
import { startTransition, useActionState, useState } from "react";
import { definirAdresseParDefaut, modifierAdresse, supprimerAdresse } from "@/lib/actions/adresses";
import type { EtatAction } from "@/lib/actions/etat";
import BoiteMessages from "../components/BoiteMessages";
import ChampsAdresse from "../components/ChampsAdresse";
import { FournisseurErreurs } from "../components/ErreurChamp";
import type { ErreursChamps } from "@/lib/validation/commun";

// « Vos adresses » : une card par adresse; l'étoile choisit l'adresse par défaut (US-25),
// l'engrenage ouvre le formulaire de modification et le ✕ supprime l'adresse
export default function GestionAdresses({ adresses }: { adresses: Adresse[] }) {
  const [enModification, setEnModification] = useState<string | null>(null);
  // Refus de validation de la dernière modification, avec l'adresse envoyée : ses erreurs ne
  // s'affichent que dans le formulaire de cette adresse, et disparaissent quand on le ferme
  const [refus, setRefus] = useState<{ adresseId: string; erreurs: ErreursChamps } | null>(null);
  const adresseModifiee = adresses.find((a) => a.id === enModification);

  // Étoile, ✕ et formulaire de modification partagent une seule boîte de messages, sous les cards :
  // la card change (étoile) ou disparaît (suppression) et le formulaire se referme après une
  // modification réussie. Le bouton cliqué indique l'action dans le champ « operation ».
  const [etatAdresses, actionAdresses, enCours] = useActionState(
    async (etat: EtatAction, formData: FormData) => {
      switch (formData.get("operation")) {
        case "supprimer":
          return supprimerAdresse(etat, formData);
        case "modifier": {
          const resultat = await modifierAdresse(etat, formData);
          // En cas d'erreur, le formulaire reste ouvert pour corriger l'adresse
          if (resultat?.ok) setEnModification(null);
          setRefus(resultat?.erreurs ? { adresseId: String(formData.get("adresseId")), erreurs: resultat.erreurs } : null);
          return resultat;
        }
        default:
          return definirAdresseParDefaut(etat, formData);
      }
    },
    null,
  );

  // Engrenage, « Annuler » : les erreurs de l'ancienne saisie ne concernent plus le formulaire affiché
  function ouvrir(adresseId: string | null) {
    setEnModification(adresseId);
    setRefus(null);
  }

  // React vide un <form action={…}> après chaque envoi, même quand l'action renvoie une erreur :
  // la saisie du formulaire de modification serait perdue. Comme dans Formulaire, on l'envoie
  // nous-mêmes (onSubmit); l'attribut action reste pour l'envoi avant le chargement du JavaScript.
  function soumettreModification(evenement: FormEvent<HTMLFormElement>) {
    evenement.preventDefault();
    const bouton = (evenement.nativeEvent as SubmitEvent).submitter;
    const donnees = new FormData(evenement.currentTarget, bouton);
    startTransition(() => actionAdresses(donnees));
  }

  return (
    <>
      <div className="accueil-boite cartes-adresses">
        {/* Sans adresse, une seule card l'indique (post-it de la maquette) */}
        {adresses.length === 0 && (
          <div className="carte-blanche carte-adresse">Aucune adresse enregistrée</div>
        )}

        {adresses.map((adresse) => (
          <div key={adresse.id} className="carte-blanche carte-adresse">
            <address>
              {adresse.prenom} {adresse.nom}
              <br />
              {adresse.ligne1}
              <br />
              {adresse.ville}
              <br />
              {adresse.codePostal}, Québec
            </address>

            <div className="carte-adresse-actions">
              {/* Une seule adresse par défaut : étoile pleine sur celle-ci, bouton étoile vide sur les autres */}
              {adresse.parDefaut ? (
                <span className="adresse-par-defaut">
                  <Star aria-hidden="true" className="etoile-pleine" />
                  Par défaut
                </span>
              ) : (
                <form action={actionAdresses} aria-busy={enCours}>
                  <input type="hidden" name="adresseId" value={adresse.id} />
                  <button
                    type="submit"
                    name="operation"
                    value="parDefaut"
                    disabled={enCours}
                    className="btn-icone"
                    aria-label={`Choisir l'adresse ${adresse.ligne1} comme adresse par défaut`}
                    title="Choisir comme adresse par défaut"
                  >
                    <Star aria-hidden="true" />
                  </button>
                </form>
              )}
              <button
                type="button"
                className="btn-icone"
                onClick={() => ouvrir(adresse.id)}
                aria-label={`Modifier l'adresse ${adresse.ligne1}`}
                aria-expanded={enModification === adresse.id}
              >
                <Settings aria-hidden="true" />
              </button>
              <form action={actionAdresses} aria-busy={enCours}>
                <input type="hidden" name="adresseId" value={adresse.id} />
                <button
                  type="submit"
                  name="operation"
                  value="supprimer"
                  disabled={enCours}
                  className="btn-icone btn-icone-supprimer"
                  aria-label={`Supprimer l'adresse ${adresse.ligne1}`}
                >
                  <X aria-hidden="true" />
                </button>
              </form>
            </div>
          </div>
        ))}
      </div>

      {/* Résultat de l'étoile, de la suppression ou de la modification (« Messages d'erreurs ici » de la maquette) */}
      {/* « Voyez les messages sous les champs » disparaît avec ces messages */}
      <BoiteMessages etat={etatAdresses?.erreurs && !refus ? null : etatAdresses} />

      {/* Formulaire de modification, visible après un clic sur l'engrenage */}
      {adresseModifiee && (
        <div className="bloc-formulaire">
          <h3 className="titre-section">Modifier l&apos;adresse :</h3>
          <form
            key={adresseModifiee.id}
            action={actionAdresses}
            onSubmit={soumettreModification}
            className="bloc-ambre formulaire-simple"
            aria-busy={enCours}
          >
            <input type="hidden" name="adresseId" value={adresseModifiee.id} />
            {/* Erreurs de validation sous chaque champ (#174) */}
            <FournisseurErreurs erreurs={refus?.adresseId === adresseModifiee.id ? refus.erreurs : undefined}>
              <ChampsAdresse adresse={adresseModifiee} />
            </FournisseurErreurs>
            <div className="rangee-boutons">
              <button type="button" className="btn-action" onClick={() => ouvrir(null)} disabled={enCours}>
                Annuler
              </button>
              <button type="submit" name="operation" value="modifier" className="btn-action" disabled={enCours}>
                Modifier
              </button>
            </div>
          </form>
        </div>
      )}
    </>
  );
}
