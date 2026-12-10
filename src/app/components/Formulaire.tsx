"use client";

import type { FormEvent, ReactNode } from "react";
import { startTransition, useActionState, useEffect, useRef } from "react";
import { unstable_rethrow } from "next/navigation";
import type { EtatAction } from "@/lib/actions/etat";
import BoiteMessages from "./BoiteMessages";

type Action = (etat: EtatAction, formData: FormData) => Promise<EtatAction>;

type FormulaireProps = {
  action: Action;
  className?: string;
  children: ReactNode;
};

// Message quand l'envoi n'atteint pas l'action ou qu'elle plante (ex. envoi trop lourd refusé par
// Next ou Vercel, réseau coupé) : affiché sous le formulaire au lieu de la page d'erreur.
const ECHEC_ENVOI: EtatAction = {
  ok: false,
  message:
    "L'envoi du formulaire a échoué. Si vous avez joint une photo, elle est peut-être trop lourde (4 Mo au plus). Réessayez.",
};

// Formulaire branché sur une server action; son message s'affiche dessous.
// React vide un <form action={…}> après chaque envoi, même quand l'action renvoie une erreur : la
// saisie serait perdue. On envoie donc le formulaire nous-mêmes (onSubmit) et on ne le vide qu'après
// une réussite. L'attribut action garde la server action elle-même, pour l'envoi avant le chargement
// du JavaScript (React ne peut pas envoyer une fonction du navigateur sans JavaScript).
export default function Formulaire({ action, className, children }: FormulaireProps) {
  const [etatSansJs, actionSansJs] = useActionState(action, null);
  const [etatEnvoi, envoyer, enCours] = useActionState(async (etat: EtatAction, donnees: FormData) => {
    try {
      return await action(etat, donnees);
    } catch (erreur) {
      unstable_rethrow(erreur); // redirect(), notFound() : laissés à Next
      console.error("Envoi du formulaire impossible :", erreur);
      return ECHEC_ENVOI;
    }
  }, null);
  const etat = etatEnvoi ?? etatSansJs;
  const formulaire = useRef<HTMLFormElement>(null);

  function soumettre(evenement: FormEvent<HTMLFormElement>) {
    evenement.preventDefault();
    const bouton = (evenement.nativeEvent as SubmitEvent).submitter;
    const donnees = new FormData(evenement.currentTarget, bouton);
    startTransition(() => envoyer(donnees));
  }

  // Après une réussite : les champs reprennent leurs valeurs par défaut (formulaire de création vide,
  // formulaire de modification avec les valeurs enregistrées)
  useEffect(() => {
    if (etat?.ok) formulaire.current?.reset();
  }, [etat]);

  return (
    <>
      <form ref={formulaire} action={actionSansJs} onSubmit={soumettre} className={className} aria-busy={enCours}>
        {children}
      </form>
      <BoiteMessages etat={etat} />
    </>
  );
}
