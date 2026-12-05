// État renvoyé par les server actions et affiché dans la boîte de messages des formulaires.
// (Fichier séparé : un fichier "use server" ne peut exporter que des fonctions async.)
export type EtatAction = { ok: boolean; message: string } | null;

export const ACTION_A_VENIR: EtatAction = {
  ok: false,
  message: "Fonctionnalité à venir : cette action n'est pas encore branchée sur la base de données.",
};
