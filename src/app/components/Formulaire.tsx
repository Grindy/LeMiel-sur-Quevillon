"use client";

import type { FormEvent, ReactNode } from "react";
import { startTransition, useActionState, useEffect, useRef, useState } from "react";
import { unstable_rethrow } from "next/navigation";
import type { EtatAction } from "@/lib/actions/etat";
import BoiteMessages from "./BoiteMessages";
import { FournisseurErreurs } from "./ErreurChamp";

type Action = (etat: EtatAction, formData: FormData) => Promise<EtatAction>;

type FormulaireProps = {
  action: Action;
  className?: string;
  // Précision ajoutée au message d'échec d'envoi (ex. taille de la photo dans FormulaireProduit)
  aideEchec?: string;
  // Garde la saisie même après une réussite (ex. communication aux Amis : l'essai envoyé à
  // l'administrateur est suivi de l'envoi du même texte à la liste, US-18)
  garderSaisie?: boolean;
  // Appelée avec chaque réponse de l'action (ex. refermer une confirmation après l'envoi, US-18)
  onResultat?: (etat: NonNullable<EtatAction>) => void;
  children: ReactNode;
};

// Message quand l'envoi échoue sans réponse de l'action (envoi trop lourd refusé par Next ou Vercel,
// réseau coupé, erreur du serveur) : affiché sous le formulaire au lieu de la page d'erreur.
// Le navigateur ne peut pas savoir si l'action a eu le temps de s'exécuter (ex. produit créé, puis
// réponse perdue) : on ne dit pas « Réessayez » sans condition, pour éviter un envoi en double
// (revue #155).
const MESSAGE_ECHEC_ENVOI =
  "L'envoi n'a pas pu être confirmé. Vérifiez si la modification a été enregistrée avant de réessayer.";

// Formulaire branché sur une server action; son message s'affiche dessous.
// React vide un <form action={…}> après chaque envoi, même quand l'action renvoie une erreur : la
// saisie serait perdue. On envoie donc le formulaire nous-mêmes (onSubmit) et on ne le vide qu'après
// une réussite. L'attribut action garde la server action elle-même, pour l'envoi avant le chargement
// du JavaScript (React ne peut pas envoyer une fonction du navigateur sans JavaScript).
export default function Formulaire({
  action,
  className,
  aideEchec,
  garderSaisie = false,
  onResultat,
  children,
}: FormulaireProps) {
  const [etatSansJs, actionSansJs] = useActionState(action, null);
  // Vrai dès le premier envoi par JavaScript : son état remplace alors celui de l'envoi sans
  // JavaScript, même s'il vaut null (un seul message affiché, celui du dernier envoi, revue #155)
  const [envoiJs, setEnvoiJs] = useState(false);
  const [etatEnvoi, envoyer, enCours] = useActionState(async (etatPrecedent: EtatAction, donnees: FormData) => {
    try {
      return await action(etatPrecedent ?? etatSansJs, donnees);
    } catch (erreur) {
      unstable_rethrow(erreur); // redirect(), notFound() : laissés à Next
      // warn et non error : en développement, console.error ouvre l'indicateur d'erreur de Next
      // alors que le message est déjà affiché sous le formulaire
      console.warn("Envoi du formulaire impossible :", erreur);
      return { ok: false, message: aideEchec ? `${MESSAGE_ECHEC_ENVOI} ${aideEchec}` : MESSAGE_ECHEC_ENVOI };
    }
  }, null);
  const etat = envoiJs ? etatEnvoi : etatSansJs;
  const formulaire = useRef<HTMLFormElement>(null);
  const dernierBouton = useRef<HTMLElement | null>(null);

  function soumettre(evenement: FormEvent<HTMLFormElement>) {
    evenement.preventDefault();
    if (enCours) return; // un envoi à la fois (#184)
    const bouton = (evenement.nativeEvent as SubmitEvent).submitter;
    dernierBouton.current = bouton;
    const donnees = new FormData(evenement.currentTarget, bouton);
    setEnvoiJs(true);
    startTransition(() => envoyer(donnees));
  }

  // Un bouton désactivé perd le focus : on le lui rend à la fin de l'envoi (clavier, lecteur d'écran),
  // sauf si la personne est passée à un autre élément
  useEffect(() => {
    if (!enCours && document.activeElement === document.body) dernierBouton.current?.focus({ preventScroll: true });
    if (!enCours) dernierBouton.current = null;
  }, [enCours]);

  // Après une réussite : les champs reprennent leurs valeurs par défaut (formulaire de création vide,
  // formulaire de modification avec les valeurs enregistrées)
  useEffect(() => {
    if (etat?.ok && !garderSaisie) formulaire.current?.reset();
  }, [etat, garderSaisie]);

  // Seulement quand la réponse change (pas quand le parent passe une nouvelle fonction)
  const dernierEtat = useRef<EtatAction>(null);
  useEffect(() => {
    if (!etat || etat === dernierEtat.current) return;
    dernierEtat.current = etat;
    onResultat?.(etat);
  }, [etat, onResultat]);

  return (
    <>
      <form ref={formulaire} action={actionSansJs} onSubmit={soumettre} className={className} aria-busy={enCours}>
        {/* Désactive tous les boutons et champs pendant l'envoi (#184). Les données sont lues avant, dans
            soumettre. .formulaire-contenu ne change pas la mise en page du formulaire. Erreurs de
            validation affichées sous chaque champ par ErreurChamp (#174). */}
        <fieldset disabled={enCours} className="formulaire-contenu">
          <FournisseurErreurs erreurs={etat?.erreurs}>{children}</FournisseurErreurs>
        </fieldset>
      </form>
      <BoiteMessages etat={etat} />
    </>
  );
}
