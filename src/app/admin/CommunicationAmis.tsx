"use client";

import { useState, type MouseEvent } from "react";
import Formulaire from "../components/Formulaire";
import { envoyerCommunication } from "@/lib/actions/communications";
import { MESSAGE_MAX, SUJET_MAX } from "@/lib/communication";
import { formaterDate } from "@/lib/format";
import ErreurChamp from "../components/ErreurChamp";

export type CodeOffert = { id: string; code: string; pourcentage: number; expireLe: Date };

// « Communication aux Amis du Rûcher » de l'administration (US-18, #98) : sujet, message en texte
// simple et code promo réservé aux Amis facultatif. Trois protections avant l'envoi à la liste :
// nombre de destinataires affiché, essai envoyé à l'administrateur seulement, et confirmation.
export default function CommunicationAmis({ destinataires, codes }: { destinataires: number; codes: CodeOffert[] }) {
  const [confirmer, setConfirmer] = useState(false);
  const libelle = destinataires === 1 ? "1 Ami du Rûcher" : `${destinataires} Amis du Rûcher`;

  // Les champs sont vérifiés par le navigateur avant d'afficher la confirmation
  function demanderConfirmation(evenement: MouseEvent<HTMLButtonElement>) {
    if (evenement.currentTarget.form?.reportValidity()) setConfirmer(true);
  }

  return (
    <section className="accueil-section" id="communication">
      <h2 className="accueil-titre">Communication aux Amis du Rûcher</h2>

      {/* Toute modification referme la confirmation (on confirme ce qu'on voit), et la réponse de
          l'action aussi. Pas au moment de l'envoi : le bouton « Confirmer » doit encore être dans le
          formulaire quand le FormData est construit avec lui. */}
      <div onInput={() => setConfirmer(false)}>
        <Formulaire
          action={envoyerCommunication}
          className="bloc-ambre formulaire-simple"
          garderSaisie
          onResultat={() => setConfirmer(false)}
        >
          <p>
            <strong>{libelle}</strong> recevront ce courriel (abonnement valide, communications
            acceptées dans « Mon compte »).
          </p>
          <label className="champ">
            Sujet
            <input name="sujet" maxLength={SUJET_MAX} required />
            <ErreurChamp nom="sujet" />
          </label>
          <label className="champ">
            Message (texte simple; une ligne vide sépare les paragraphes)
            <textarea name="message" rows={8} maxLength={MESSAGE_MAX} required />
            <ErreurChamp nom="message" />
          </label>
          <label className="champ">
            Offre exclusive (facultatif)
            <select name="codePromoId" defaultValue="">
              <option value="">Aucun code promo</option>
              {codes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.code} : {c.pourcentage} % jusqu&apos;au {formaterDate(c.expireLe)}
                </option>
              ))}
            </select>
            <ErreurChamp nom="codePromoId" />
          </label>
          {codes.length === 0 && (
            <p>Aucun code promo réservé aux Amis n&apos;est actif. Créez-en un plus haut pour l&apos;annoncer.</p>
          )}

          {confirmer ? (
            <div className="confirmation-envoi" role="alert">
              <p>
                Envoyer ce courriel à <strong>{libelle}</strong>? Cette action ne peut pas être annulée.
              </p>
              <input type="hidden" name="confirmation" value="oui" />
              <div className="rangee-boutons">
                <button type="button" className="btn-action" onClick={() => setConfirmer(false)}>
                  Annuler
                </button>
                <button type="submit" name="mode" value="envoi" className="btn-action">
                  Confirmer l&apos;envoi à {libelle}
                </button>
              </div>
            </div>
          ) : (
            <div className="rangee-boutons">
              <button type="submit" name="mode" value="essai" className="btn-action">
                M&apos;envoyer un essai
              </button>
              <button
                type="button"
                className="btn-action"
                onClick={demanderConfirmation}
                disabled={destinataires === 0}
              >
                Envoyer à la liste ({libelle})
              </button>
            </div>
          )}
        </Formulaire>
      </div>
    </section>
  );
}
