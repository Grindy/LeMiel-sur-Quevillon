// État renvoyé par les server actions et affiché dans la boîte de messages des formulaires.
// (Fichier séparé : un fichier "use server" ne peut exporter que des fonctions async.)
// erreurs : messages de validation par nom de champ (#174), affichés sous chaque champ par
// ErreurChamp (src/app/components/ErreurChamp.tsx).
export type EtatAction = { ok: boolean; message: string; erreurs?: Partial<Record<string, string[]>> } | null;

export const MESSAGE_CHAMPS_A_CORRIGER = "Certains champs sont à corriger : voyez les messages sous les champs.";

// Refus de validation : message général dans la boîte de messages, détail sous chaque champ. Une
// erreur sans champ affiché (ex. « formulaire » : champ en trop, identifiant caché invalide) est
// mise dans le message général, puisqu'aucun ErreurChamp ne l'affichera.
export function etatInvalide(erreurs: Partial<Record<string, string[]>>, champsAffiches: readonly string[]): EtatAction {
  const parties = new Set<string>();
  for (const [nom, messages] of Object.entries(erreurs)) {
    if (!champsAffiches.includes(nom)) for (const message of messages ?? []) parties.add(message);
  }
  if (Object.keys(erreurs).some((nom) => champsAffiches.includes(nom))) parties.add(MESSAGE_CHAMPS_A_CORRIGER);
  return { ok: false, message: [...parties].join(" "), erreurs };
}

export const ACTION_A_VENIR: EtatAction = {
  ok: false,
  message: "Fonctionnalité à venir : cette action n'est pas encore branchée sur la base de données.",
};
