"use client";

import type { FormEvent, ReactNode } from "react";
import { startTransition, useActionState, useEffect, useRef } from "react";
import type { EtatAction } from "@/lib/actions/etat";
import BoiteMessages from "./BoiteMessages";

type FormulaireProps = {
  action: (etat: EtatAction, formData: FormData) => Promise<EtatAction>;
  className?: string;
  children: ReactNode;
};

// Formulaire branché sur une server action; son message s'affiche dessous.
// React vide un <form action={…}> après chaque envoi, même quand l'action renvoie une erreur : la
// saisie serait perdue. On envoie donc le formulaire nous-mêmes (onSubmit) et on ne le vide qu'après
// une réussite. L'attribut action reste pour l'envoi avant le chargement du JavaScript.
export default function Formulaire({ action, className, children }: FormulaireProps) {
  const [etat, formAction, enCours] = useActionState(action, null);
  const formulaire = useRef<HTMLFormElement>(null);

  function soumettre(evenement: FormEvent<HTMLFormElement>) {
    evenement.preventDefault();
    const bouton = (evenement.nativeEvent as SubmitEvent).submitter;
    const donnees = new FormData(evenement.currentTarget, bouton);
    startTransition(() => formAction(donnees));
  }

  // Après une réussite : les champs reprennent leurs valeurs par défaut (formulaire de création vide,
  // formulaire de modification avec les valeurs enregistrées)
  useEffect(() => {
    if (etat?.ok) formulaire.current?.reset();
  }, [etat]);

  return (
    <>
      <form ref={formulaire} action={formAction} onSubmit={soumettre} className={className} aria-busy={enCours}>
        {children}
      </form>
      <BoiteMessages etat={etat} />
    </>
  );
}
