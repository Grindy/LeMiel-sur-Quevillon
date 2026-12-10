"use client";

import { TriangleAlert } from "lucide-react";
import { useEffect, useState, useTransition } from "react";
import { supprimerMesDonnees } from "@/lib/actions/compte";
import type { EtatAction } from "@/lib/actions/etat";
import BoiteMessages from "../components/BoiteMessages";

// « Supprimer mes données » (US-28, #97) : avertissement (irréversible, commandes conservées) et
// confirmation dans une popup avant d'appeler supprimerMesDonnees (#95). Après la suppression, le
// compte Clerk n'existe plus : on recharge la page d'accueil, où la personne arrive déconnectée.
// abonne : Ami du Rûcher; l'abonnement sera annulé immédiatement, sans remboursement (#96)
export default function SupprimerCompte({ abonne }: { abonne: boolean }) {
  const [confirmation, setConfirmation] = useState(false);
  const [etat, setEtat] = useState<EtatAction>(null);
  const [enCours, demarrer] = useTransition();

  // Échap ferme la popup (sauf pendant la suppression)
  useEffect(() => {
    if (!confirmation) return;
    function touche(evenement: KeyboardEvent) {
      if (evenement.key === "Escape" && !enCours) setConfirmation(false);
    }
    document.addEventListener("keydown", touche);
    return () => document.removeEventListener("keydown", touche);
  }, [confirmation, enCours]);

  function supprimer() {
    demarrer(async () => {
      const resultat = await supprimerMesDonnees();
      setEtat(resultat);
      if (!resultat?.ok) {
        setConfirmation(false); // le message d'erreur s'affiche sous le bouton
        return;
      }
      // Rechargement complet vers l'accueil plutôt que signOut() : la session a été révoquée avec le
      // compte Clerk, et signOut() attendait longtemps une session qui n'existe plus. Au rechargement,
      // Clerk constate que la session n'est plus valide et la personne arrive déconnectée.
      window.location.replace("/");
    });
  }

  return (
    <div className="accueil-boite">
      <p>
        Vous pouvez demander la suppression de vos données personnelles (Loi 25). Votre nom, votre
        courriel, votre téléphone, vos adresses et votre panier seront effacés et votre compte sera
        fermé.
      </p>
      <button type="button" className="btn-action" onClick={() => setConfirmation(true)}>
        Supprimer mes données
      </button>
      <BoiteMessages etat={etat} />

      {confirmation && (
        <div className="popup-fond">
          <div
            className="popup"
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="suppression-titre"
            aria-describedby="suppression-texte"
          >
            <h2 id="suppression-titre" className="popup-titre">
              Supprimer mes données?
              <TriangleAlert className="popup-icone popup-icone-erreur" aria-hidden="true" />
            </h2>
            <div id="suppression-texte">
              <p>
                <strong>Cette action est irréversible.</strong> Vos informations personnelles, vos
                adresses et votre panier seront supprimés et vous ne pourrez plus vous connecter avec
                ce compte.
              </p>
              {abonne && (
                <p>
                  <strong>Votre abonnement aux Amis du Rûcher sera annulé immédiatement</strong>, sans
                  remboursement du mois en cours.
                </p>
              )}
              <p>
                Vos commandes sont conservées pour la comptabilité de l&apos;organisme, avec le
                nom, le téléphone et l&apos;adresse de livraison inscrits sur chacune.
              </p>
            </div>
            <div className="popup-actions">
              {/* Focus sur « Annuler » : le choix sans danger est celui par défaut */}
              <button
                type="button"
                className="btn-action"
                onClick={() => setConfirmation(false)}
                disabled={enCours}
                autoFocus
              >
                Annuler
              </button>
              <button type="button" className="btn-action btn-danger" onClick={supprimer} disabled={enCours}>
                {enCours ? "Suppression…" : "Oui, supprimer"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
