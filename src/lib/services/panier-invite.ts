import "server-only";

// Témoin du panier d'invité (#120). La lecture fonctionne partout côté serveur; l'écriture et la
// suppression seulement dans une server action ou un route handler (règle de Next.js).

import { cookies } from "next/headers";
import {
  DUREE_TEMOIN_PANIER_S,
  ecrirePanierInvite,
  lirePanierInvite,
  NOM_TEMOIN_PANIER,
  type LigneInvite,
} from "@/lib/panier-invite";

export async function lireTemoinPanier(): Promise<LigneInvite[]> {
  return lirePanierInvite((await cookies()).get(NOM_TEMOIN_PANIER)?.value);
}

export async function temoinPanierPresent(): Promise<boolean> {
  return (await cookies()).has(NOM_TEMOIN_PANIER);
}

// Panier vide : le témoin est supprimé plutôt que gardé avec « [] »
export async function ecrireTemoinPanier(lignes: LigneInvite[]): Promise<void> {
  const temoins = await cookies();
  if (lignes.length === 0) {
    temoins.delete(NOM_TEMOIN_PANIER);
    return;
  }
  temoins.set(NOM_TEMOIN_PANIER, ecrirePanierInvite(lignes), {
    httpOnly: true, // jamais lu par le JavaScript du navigateur
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: DUREE_TEMOIN_PANIER_S,
  });
}

export async function supprimerTemoinPanier(): Promise<void> {
  (await cookies()).delete(NOM_TEMOIN_PANIER);
}
