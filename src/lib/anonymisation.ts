// Valeurs neutres d'un compte anonymisé (US-28, ENF-05, Loi 25). Fonction pure, testée : la
// transaction qui les enregistre est dans src/lib/services/utilisateurs.ts.
//
// La fiche Utilisateur n'est pas supprimée : ses commandes restent pour la comptabilité (rapport
// annuel, US-16). Le courriel est unique dans la BD : la valeur neutre contient l'identifiant de la
// fiche (qui ne révèle rien sur la personne). Le domaine « .invalid » est réservé (RFC 2606) : aucun
// courriel ne peut y être envoyé par erreur.

export const PRENOM_ANONYME = "Compte";
export const NOM_ANONYME = "supprimé";

export function donneesAnonymisees(utilisateurId: string, maintenant: Date = new Date()) {
  return {
    prenom: PRENOM_ANONYME,
    nom: NOM_ANONYME,
    courriel: `supprime-${utilisateurId}@anonyme.invalid`,
    telephone: null,
    clerkId: null, // le compte Clerk est supprimé; la fiche ne peut plus être reliée à une connexion
    stripeCustomerId: null, // le client Stripe est supprimé aussi (supprimerClientStripe)
    anonymiseLe: maintenant,
  };
}
