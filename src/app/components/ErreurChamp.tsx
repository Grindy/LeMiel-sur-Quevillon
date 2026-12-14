"use client";

import { createContext, use, useEffect, useRef, type ReactNode } from "react";

type Erreurs = Partial<Record<string, string[]>> | undefined;

// Erreurs de validation du dernier envoi (#174), fournies par Formulaire (ou un formulaire écrit à
// la main comme InfosPersonnelles) à tous les champs qu'il contient.
// Après un refus, le focus va au premier champ en erreur : un lecteur d'écran lit alors son nom, son
// message (dans le <label>) et « invalide », sans qu'il faille reparcourir le formulaire.
const ContexteErreurs = createContext<Erreurs>(undefined);

export function FournisseurErreurs({ erreurs, children }: { erreurs: Erreurs; children: ReactNode }) {
  const champs = useRef<HTMLDivElement>(null);

  // Les effets des ErreurChamp (aria-invalid) passent avant celui-ci
  useEffect(() => {
    if (erreurs) champs.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
  }, [erreurs]);

  // display: contents : la mise en page du formulaire ne voit pas ce <div>
  return (
    <ContexteErreurs value={erreurs}>
      <div ref={champs} style={{ display: "contents" }}>
        {children}
      </div>
    </ContexteErreurs>
  );
}

// Message d'erreur d'un champ, à placer dans son <label> juste après le contrôle : le message fait
// alors partie du nom accessible du champ (lu par un lecteur d'écran). Rien si le champ est valide.
// Le contrôle du <label> reçoit aria-invalid tant que le message est affiché.
export default function ErreurChamp({ nom }: { nom: string }) {
  const messages = use(ContexteErreurs)?.[nom];
  const enErreur = messages !== undefined && messages.length > 0;
  const message = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const controle = enErreur ? message.current?.closest("label")?.control : null;
    if (!controle) return;
    controle.setAttribute("aria-invalid", "true");
    return () => controle.removeAttribute("aria-invalid");
  }, [enErreur]);

  if (!enErreur) return null;
  return (
    <span ref={message} className="erreur-champ">
      {[...new Set(messages)].join(" ")}
    </span>
  );
}
