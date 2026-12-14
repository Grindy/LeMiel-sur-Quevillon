import "server-only";

import { headers } from "next/headers";
import { env } from "@/lib/env";

// Adresse de notre site pour les retours de Stripe (success_url, cancel_url) : NEXT_PUBLIC_APP_URL si
// elle est définie (#171), sinon lue dans la requête
// d'une server action (commande #60, abonnement #78). Une server action reçoit toujours l'en-tête
// Origin, que Next compare à l'hôte (protection CSRF) avant d'exécuter l'action.
export async function origineDuSite(): Promise<string> {
  const adresse = env("NEXT_PUBLIC_APP_URL");
  if (adresse) return new URL(adresse).origin;

  const entetes = await headers();
  const origine = entetes.get("origin");
  if (origine) return origine;
  const hote = entetes.get("x-forwarded-host") ?? entetes.get("host");
  if (!hote) throw new Error("Adresse du site introuvable dans la requête.");
  return `${entetes.get("x-forwarded-proto") ?? "https"}://${hote}`;
}
