"use client";

import type { Adresse } from "@prisma/client";
import { Settings, X } from "lucide-react";
import { useState } from "react";
import { modifierAdresse, supprimerAdresse } from "@/lib/actions/adresses";
import ChampsAdresse from "../components/ChampsAdresse";
import Formulaire from "../components/Formulaire";

// « Vos adresses » : une card par adresse; l'engrenage ouvre le formulaire de modification
export default function GestionAdresses({ adresses }: { adresses: Adresse[] }) {
  const [enModification, setEnModification] = useState<string | null>(null);
  const adresseModifiee = adresses.find((a) => a.id === enModification);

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
              <button
                type="button"
                className="btn-icone"
                onClick={() => setEnModification(adresse.id)}
                aria-label={`Modifier l'adresse ${adresse.ligne1}`}
                aria-expanded={enModification === adresse.id}
              >
                <Settings aria-hidden="true" />
              </button>
              <Formulaire action={supprimerAdresse}>
                <input type="hidden" name="adresseId" value={adresse.id} />
                <button
                  type="submit"
                  className="btn-icone btn-icone-supprimer"
                  aria-label={`Supprimer l'adresse ${adresse.ligne1}`}
                >
                  <X aria-hidden="true" />
                </button>
              </Formulaire>
            </div>
          </div>
        ))}
      </div>

      {/* Formulaire de modification, visible après un clic sur l'engrenage */}
      {adresseModifiee && (
        <div className="bloc-formulaire">
          <h3 className="titre-section">Modifier l&apos;adresse :</h3>
          <Formulaire key={adresseModifiee.id} action={modifierAdresse} className="bloc-ambre formulaire-simple">
            <input type="hidden" name="adresseId" value={adresseModifiee.id} />
            <ChampsAdresse adresse={adresseModifiee} />
            <div className="rangee-boutons">
              <button type="button" className="btn-action" onClick={() => setEnModification(null)}>
                Annuler
              </button>
              <button type="submit" className="btn-action">
                Modifier
              </button>
            </div>
          </Formulaire>
        </div>
      )}
    </>
  );
}
