"use client";

import { createContext, use, type ReactNode } from "react";

type Erreurs = Partial<Record<string, string[]>> | undefined;

// Erreurs de validation du dernier envoi (#174), fournies par Formulaire (ou un formulaire écrit à
// la main comme InfosPersonnelles) à tous les champs qu'il contient
const ContexteErreurs = createContext<Erreurs>(undefined);

export function FournisseurErreurs({ erreurs, children }: { erreurs: Erreurs; children: ReactNode }) {
  return <ContexteErreurs value={erreurs}>{children}</ContexteErreurs>;
}

// Message d'erreur d'un champ, à placer dans son <label> juste après le contrôle : le message fait
// alors partie du nom accessible du champ (lu par un lecteur d'écran). Rien si le champ est valide.
export default function ErreurChamp({ nom }: { nom: string }) {
  const messages = use(ContexteErreurs)?.[nom];
  if (!messages || messages.length === 0) return null;
  return <span className="erreur-champ">{[...new Set(messages)].join(" ")}</span>;
}
