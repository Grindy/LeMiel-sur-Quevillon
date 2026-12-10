// Panier d'un invité (#120) : lignes (produitId, quantite) gardées dans un témoin httpOnly, sans
// changement à la base. Module PUR (pas de « server-only ») : testé par Vitest et utilisé par
// src/lib/services/panier-invite.ts et src/lib/actions/panier.ts.
// Le témoin ne contient jamais de prix : le produit est relu dans la BD à chaque affichage (RM-12).
// Il peut être modifié par le navigateur : chaque ligne est revalidée ici (forme) et contre la BD
// (stock, statut) avant d'être utilisée.

import { QUANTITE_MAX_LIGNE, stockDisponiblePourClient } from "./panier";
import type { StatutProduit } from "@prisma/client";

export const NOM_TEMOIN_PANIER = "lmsq_panier_invite";
// Jeton aléatoire du panier d'invité (revue #161), écrit avec le premier produit ajouté. La fusion
// le retient dans Panier.jetonInviteFusionne : deux requêtes qui portent le même témoin (deux
// onglets rafraîchis après la connexion) ne fusionnent qu'une fois.
export const NOM_TEMOIN_JETON = "lmsq_panier_invite_jeton";
export const DUREE_TEMOIN_PANIER_S = 30 * 24 * 60 * 60; // 30 jours
export const MAX_LIGNES_INVITE = 50; // garde le témoin bien sous la limite de 4 Ko des navigateurs
export const MESSAGE_PANIER_PLEIN = `Le panier ne peut contenir plus de ${MAX_LIGNES_INVITE} produits différents.`;
export const MESSAGE_LIGNE_PLEINE = `Le panier ne peut contenir plus de ${QUANTITE_MAX_LIGNE} exemplaires d'un même produit.`;

export type LigneInvite = { produitId: string; quantite: number };

const ID_VALIDE = /^[A-Za-z0-9_-]{1,64}$/;

// Valeur du témoin → lignes valides, dans l'ordre d'ajout. Valeur absente, illisible ou modifiée :
// les lignes invalides sont ignorées (jamais d'erreur), un produit en double n'est gardé qu'une fois.
// Une quantité au-delà de QUANTITE_MAX_LIGNE est ramenée à ce maximum plutôt qu'ignorée (revue
// #161) : la ligne ne disparaît pas du panier sans message.
export function lirePanierInvite(valeur: string | undefined): LigneInvite[] {
  if (!valeur) return [];
  let donnees: unknown;
  try {
    donnees = JSON.parse(valeur);
  } catch {
    return [];
  }
  if (!Array.isArray(donnees)) return [];

  const lignes: LigneInvite[] = [];
  for (const element of donnees) {
    if (!Array.isArray(element) || element.length !== 2) continue;
    const [produitId, quantite] = element;
    if (typeof produitId !== "string" || !ID_VALIDE.test(produitId)) continue;
    if (!Number.isInteger(quantite) || quantite < 1) continue;
    if (lignes.some((l) => l.produitId === produitId)) continue;
    lignes.push({ produitId, quantite: Math.min(quantite, QUANTITE_MAX_LIGNE) });
    if (lignes.length === MAX_LIGNES_INVITE) break;
  }
  return lignes;
}

const JETON_VALIDE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

// Valeur du témoin du jeton → jeton (UUID), ou null s'il est absent ou modifié
export function lireJetonPanier(valeur: string | undefined): string | null {
  return valeur && JETON_VALIDE.test(valeur) ? valeur : null;
}

// Vrai si ce panier d'invité a déjà été fusionné dans ce panier du compte. Sans jeton (témoin plus
// ancien ou modifié), la fusion se fait : on ne peut pas savoir, et c'est le comportement d'avant.
export function fusionDejaFaite(jetonDuCompte: string | null, jetonDuTemoin: string | null): boolean {
  return jetonDuTemoin !== null && jetonDuCompte === jetonDuTemoin;
}

// Lignes → valeur du témoin (format compact : [["id", 2], …])
export function ecrirePanierInvite(lignes: LigneInvite[]): string {
  return JSON.stringify(lignes.map((l) => [l.produitId, l.quantite]));
}

export function quantiteInvite(lignes: LigneInvite[], produitId: string): number {
  return lignes.find((l) => l.produitId === produitId)?.quantite ?? 0;
}

// Quantité d'un produit remplacée (0 retire la ligne). Un nouveau produit est ajouté à la fin.
// null : le panier a déjà MAX_LIGNES_INVITE produits différents.
export function remplacerLigne(lignes: LigneInvite[], produitId: string, quantite: number): LigneInvite[] | null {
  if (quantite <= 0) return lignes.filter((l) => l.produitId !== produitId);
  if (lignes.some((l) => l.produitId === produitId)) {
    return lignes.map((l) => (l.produitId === produitId ? { produitId, quantite } : l));
  }
  if (lignes.length >= MAX_LIGNES_INVITE) return null;
  return [...lignes, { produitId, quantite }];
}

type ProduitFusion = { statut: StatutProduit; quantiteDisponible: number };

// Fusion à la connexion (#120) : nouvelle quantité de la ligne du compte pour un produit du panier
// d'invité, ou null s'il n'y a rien à changer. Les quantités sont additionnées sans dépasser le
// stock disponible pour le client (stock publié + ses réservations, #59) ni QUANTITE_MAX_LIGNE.
// Produit introuvable, en brouillon ou épuisé : ignoré. Une quantité du compte déjà plus grande que
// le stock n'est jamais réduite ici (la page du panier l'indique, comme avant la connexion).
export function quantiteApresFusion(
  produit: ProduitFusion | null,
  dansLeCompte: number,
  dansLeTemoin: number,
  reserveParLeClient = 0,
): number | null {
  if (!produit || produit.statut === "BROUILLON") return null;
  const plafond = Math.min(QUANTITE_MAX_LIGNE, stockDisponiblePourClient(produit, reserveParLeClient));
  const quantite = Math.min(dansLeCompte + dansLeTemoin, plafond);
  return quantite > dansLeCompte ? quantite : null;
}
