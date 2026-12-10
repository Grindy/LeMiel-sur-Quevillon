// Limite des requêtes sensibles (ENF-04, #66) : 10 requêtes par minute et par utilisateur sur les
// actions de paiement et d'abonnement. Module PUR (pas de « server-only »), testé par Vitest; le
// compteur en BD est dans src/lib/services/limite-requetes.ts.
//
// Fenêtre glissante estimée : on compte les requêtes par minute civile (une ligne par minute), puis
// on ajoute à la minute courante la part de la minute précédente qui tombe encore dans les 60
// dernières secondes. Une fenêtre fixe seule laisserait passer 20 requêtes à cheval sur deux minutes.

export const LIMITE_PAR_MINUTE = 10;

// Plafond du compte enregistré pour une minute : les clics refusés au-delà ne s'accumulent pas
// (revue #156). Sans plafond, 40 clics pendant une minute bloqueraient encore la moitié de la
// suivante (1 + 40 × 1/2 = 21), alors que le message promet une minute d'attente.
export const PLAFOND_COMPTE = LIMITE_PAR_MINUTE + 1;

export const MESSAGE_TROP_DE_REQUETES =
  "Trop de tentatives en peu de temps. Veuillez patienter une minute avant de réessayer.";

// Actions limitées. La clé en BD est « action:utilisateurId » : chaque action a sa propre limite.
export type ActionLimitee = "paiement" | "abonnement";

// Début de la minute civile de « maintenant » (secondes et millisecondes à 0, en UTC)
export function debutFenetre(maintenant: Date): Date {
  const debut = new Date(maintenant);
  debut.setUTCSeconds(0, 0);
  return debut;
}

// Nombre estimé de requêtes dans les 60 dernières secondes. compteCourant comprend la requête en
// cours. Ex. à 15 s dans la minute : toute la minute courante + 3/4 de la précédente.
export function requetesEstimees(compteCourant: number, comptePrecedent: number, maintenant: Date): number {
  const ecoule = (maintenant.getTime() - debutFenetre(maintenant).getTime()) / 60_000;
  return compteCourant + comptePrecedent * (1 - ecoule);
}

export function limiteDepassee(
  compteCourant: number,
  comptePrecedent: number,
  maintenant: Date,
  limite: number = LIMITE_PAR_MINUTE,
): boolean {
  return requetesEstimees(compteCourant, comptePrecedent, maintenant) > limite;
}
