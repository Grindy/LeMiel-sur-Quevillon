// Reprise des courriels envoyés après le paiement (#154) : fonctions PURES (pas de « server-only »),
// testées par Vitest. L'envoi et l'enregistrement sont dans src/lib/services/courriels-commande.ts.

// Résultat de chaque courriel d'une commande :
// - envoye : envoyé maintenant; deja : envoyé avant (champ *EnvoyeLe rempli);
// - sans-courriel : reçu impossible, le compte est supprimé (US-28) sans courriel de secours;
// - echec : l'envoi a échoué (Resend, variable manquante), à reprendre.
export type EtatCourriel = "envoye" | "deja" | "sans-courriel" | "echec";
export type ResultatCourriels = { recu: EtatCourriel; livraison: EtatCourriel };

// Délai avant d'afficher une commande dans « Courriels non envoyés » de /admin : ses courriels partent
// après la réponse du webhook (ENF-07), il ne faut pas la signaler pendant l'envoi.
export const DELAI_AVANT_REPRISE_MS = 5 * 60 * 1000;

export function payeeAvantReprise(maintenant: Date): Date {
  return new Date(maintenant.getTime() - DELAI_AVANT_REPRISE_MS);
}

// Message affiché à l'administrateur après « Renvoyer » (numéro de la commande)
export function messageRenvoi(numero: number, { recu, livraison }: ResultatCourriels): { ok: boolean; message: string } {
  const echecs = [
    recu === "echec" && "le reçu au client",
    livraison === "echec" && "la copie au bénévole livreur",
  ].filter(Boolean);
  if (echecs.length > 0) {
    return {
      ok: false,
      message: `Commande n° ${numero} : l'envoi a encore échoué (${echecs.join(" et ")}). Vérifiez RESEND_API_KEY, COURRIEL_LIVRAISON et COURRIEL_EXPEDITEUR, puis réessayez.`,
    };
  }
  const envoyes = [recu === "envoye" && "le reçu au client", livraison === "envoye" && "la copie au bénévole livreur"].filter(
    Boolean,
  );
  const sansCourriel = recu === "sans-courriel" ? " Le compte du client est supprimé : aucun reçu ne peut lui être envoyé." : "";
  if (envoyes.length === 0) {
    return { ok: true, message: `Commande n° ${numero} : rien à renvoyer.${sansCourriel}` };
  }
  const libelle = envoyes.length > 1 ? "courriels envoyés" : "courriel envoyé";
  return { ok: true, message: `Commande n° ${numero} : ${libelle} (${envoyes.join(" et ")}).${sansCourriel}` };
}
