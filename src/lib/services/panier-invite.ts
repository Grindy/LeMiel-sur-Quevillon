import "server-only";

// Témoin du panier d'invité (#120). La lecture fonctionne partout côté serveur; l'écriture et la
// suppression seulement dans une server action ou un route handler (règle de Next.js).

import { randomUUID } from "node:crypto";
import { cookies } from "next/headers";
import {
  DUREE_TEMOIN_PANIER_S,
  ecrirePanierInvite,
  lireJetonPanier,
  lirePanierInvite,
  NOM_TEMOIN_JETON,
  NOM_TEMOIN_PANIER,
  type LigneInvite,
} from "@/lib/panier-invite";

const OPTIONS_TEMOIN = {
  httpOnly: true, // jamais lu par le JavaScript du navigateur
  sameSite: "lax",
  secure: process.env.NODE_ENV === "production",
  path: "/",
  maxAge: DUREE_TEMOIN_PANIER_S,
} as const;

export async function lireTemoinPanier(): Promise<LigneInvite[]> {
  return lirePanierInvite((await cookies()).get(NOM_TEMOIN_PANIER)?.value);
}

// Jeton du panier d'invité (revue #161), ou null s'il est absent ou modifié
export async function lireJetonTemoin(): Promise<string | null> {
  return lireJetonPanier((await cookies()).get(NOM_TEMOIN_JETON)?.value);
}

export async function temoinPanierPresent(): Promise<boolean> {
  return (await cookies()).has(NOM_TEMOIN_PANIER);
}

// Panier vide : les témoins sont supprimés plutôt que gardés avec « [] ». Un nouveau panier
// d'invité reçoit un jeton aléatoire; il garde le même jeton tant que le témoin existe (et sa durée
// est prolongée avec lui).
export async function ecrireTemoinPanier(lignes: LigneInvite[]): Promise<void> {
  const temoins = await cookies();
  if (lignes.length === 0) {
    temoins.delete(NOM_TEMOIN_PANIER);
    temoins.delete(NOM_TEMOIN_JETON);
    return;
  }
  const jeton = lireJetonPanier(temoins.get(NOM_TEMOIN_JETON)?.value) ?? randomUUID();
  temoins.set(NOM_TEMOIN_PANIER, ecrirePanierInvite(lignes), OPTIONS_TEMOIN);
  temoins.set(NOM_TEMOIN_JETON, jeton, OPTIONS_TEMOIN);
}

export async function supprimerTemoinPanier(): Promise<void> {
  const temoins = await cookies();
  temoins.delete(NOM_TEMOIN_PANIER);
  temoins.delete(NOM_TEMOIN_JETON);
}
