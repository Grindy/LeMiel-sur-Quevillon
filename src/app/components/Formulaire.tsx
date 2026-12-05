"use client";

import type { ReactNode } from "react";
import { useActionState } from "react";
import type { EtatAction } from "@/lib/actions/etat";
import BoiteMessages from "./BoiteMessages";

type FormulaireProps = {
  action: (etat: EtatAction, formData: FormData) => Promise<EtatAction>;
  className?: string;
  children: ReactNode;
};

// Formulaire branché sur une server action; son message s'affiche dessous
export default function Formulaire({ action, className, children }: FormulaireProps) {
  const [etat, formAction, enCours] = useActionState(action, null);

  return (
    <>
      <form action={formAction} className={className} aria-busy={enCours}>
        {children}
      </form>
      <BoiteMessages etat={etat} />
    </>
  );
}
