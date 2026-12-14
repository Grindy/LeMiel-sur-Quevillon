"use client";

import type { Utilisateur } from "@prisma/client";
import { Settings } from "lucide-react";
import type { FormEvent } from "react";
import { startTransition, useActionState, useState } from "react";
import { modifierInfosPersonnelles } from "@/lib/actions/compte";
import type { EtatAction } from "@/lib/actions/etat";
import BoiteMessages from "../components/BoiteMessages";
import ModifierCourriel from "./ModifierCourriel";
import ErreurChamp, { FournisseurErreurs } from "../components/ErreurChamp";
import type { ErreursChamps } from "@/lib/validation/commun";

type Infos = Pick<Utilisateur, "prenom" | "nom" | "courriel" | "telephone">;

// « Vos informations » (US-26) : la card affiche les informations du compte; l'engrenage ouvre le
// formulaire du prénom, du nom et du téléphone (#92) et celui du courriel (vérifié par Clerk).
export default function InfosPersonnelles({ infos }: { infos: Infos }) {
  const [enModification, setEnModification] = useState(false);
  // Erreurs de validation du dernier envoi, effacées quand on ferme le formulaire
  const [erreurs, setErreurs] = useState<ErreursChamps>();

  const [etat, action, enCours] = useActionState(async (etatPrecedent: EtatAction, formData: FormData) => {
    const resultat = await modifierInfosPersonnelles(etatPrecedent, formData);
    // En cas d'erreur, le formulaire reste ouvert pour corriger la saisie
    if (resultat?.ok) setEnModification(false);
    setErreurs(resultat?.erreurs);
    return resultat;
  }, null);

  function ouvrir(ouvert: boolean) {
    setEnModification(ouvert);
    setErreurs(undefined);
  }

  // Comme dans Formulaire : envoi par onSubmit pour que React ne vide pas la saisie après une erreur
  function soumettre(evenement: FormEvent<HTMLFormElement>) {
    evenement.preventDefault();
    const donnees = new FormData(evenement.currentTarget);
    startTransition(() => action(donnees));
  }

  return (
    <>
      <div className="accueil-boite">
        <div className="carte-blanche">
          <dl className="infos-personnelles">
            <dt>Prénom</dt>
            <dd>{infos.prenom || "Non renseigné"}</dd>
            <dt>Nom</dt>
            <dd>{infos.nom || "Non renseigné"}</dd>
            <dt>Courriel</dt>
            <dd>{infos.courriel}</dd>
            <dt>Téléphone</dt>
            <dd>{infos.telephone ?? "Non renseigné"}</dd>
          </dl>
          <div className="carte-adresse-actions">
            <button
              type="button"
              className="btn-icone"
              onClick={() => ouvrir(!enModification)}
              aria-label="Modifier mes informations"
              aria-expanded={enModification}
              title="Modifier mes informations"
            >
              <Settings aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>

      {/* Résultat de la modification (« Messages d'erreurs ici » de la maquette) */}
      <BoiteMessages etat={etat?.erreurs && !erreurs ? null : etat} />

      {enModification && (
        <>
          <div className="bloc-formulaire">
            <h3 className="titre-section">Modifier mes informations :</h3>
            <form action={action} onSubmit={soumettre} className="bloc-ambre formulaire-simple" aria-busy={enCours}>
              {/* Erreurs de validation sous chaque champ (#174) */}
              <FournisseurErreurs erreurs={erreurs}>
                <div className="champs-grille">
                  <label className="champ">
                    Prénom
                    <input name="prenom" defaultValue={infos.prenom} autoComplete="given-name" required />
                    <ErreurChamp nom="prenom" />
                  </label>
                  <label className="champ">
                    Nom
                    <input name="nom" defaultValue={infos.nom} autoComplete="family-name" required />
                    <ErreurChamp nom="nom" />
                  </label>
                  <label className="champ">
                    Téléphone (facultatif)
                    <input
                      name="telephone"
                      type="tel"
                      defaultValue={infos.telephone ?? ""}
                      autoComplete="tel"
                      placeholder="819-555-0123"
                    />
                    <ErreurChamp nom="telephone" />
                  </label>
                </div>
              </FournisseurErreurs>
              <div className="rangee-boutons">
                <button type="button" className="btn-action" onClick={() => ouvrir(false)} disabled={enCours}>
                  Annuler
                </button>
                <button type="submit" className="btn-action" disabled={enCours}>
                  Enregistrer
                </button>
              </div>
            </form>
          </div>

          <ModifierCourriel courrielActuel={infos.courriel} />
        </>
      )}
    </>
  );
}
