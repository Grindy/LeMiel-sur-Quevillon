import "server-only";

// Lecture des codes promo (US-19). Règles dans src/lib/code-promo.ts (pur, testé).

import type { CodePromo, Prisma } from "@prisma/client";
import { verifierCodePromo, type ResultatCode } from "@/lib/code-promo";
import { prisma } from "@/lib/prisma";

type Client = Prisma.TransactionClient | typeof prisma;

// Commandes EN_ATTENTE (pas encore expirées) d'AUTRES clients avec ce code : chacune réserve une
// utilisation jusqu'à son paiement (utilisations + 1, webhook #63) ou son annulation. Sans elles,
// deux clients pourraient payer la dernière utilisation d'un code en même temps (RM-10).
export async function utilisationsEnCours(
  tx: Client,
  codePromoId: string,
  utilisateurId: string,
  maintenant: Date = new Date(),
): Promise<number> {
  return tx.commande.count({
    where: { codePromoId, statut: "EN_ATTENTE", expireLe: { gt: maintenant }, utilisateurId: { not: utilisateurId } },
  });
}

// Code appliqué au panier du client et son état ACTUEL : il a pu expirer, être épuisé ou désactivé,
// ou le client a pu perdre son statut d'Ami depuis « Appliquer ». Un code qui n'est plus valide est
// affiché avec son message et ne donne aucun rabais.
export type CodePanier = { code: string; resultat: ResultatCode } | null;

export async function codePromoDuPanier(utilisateurId: string | null, estAmi: boolean): Promise<CodePanier> {
  if (!utilisateurId) return null;
  const panier = await prisma.panier.findUnique({
    where: { utilisateurId },
    select: { codePromo: true },
  });
  if (!panier?.codePromo) return null;
  const enCours = await utilisationsEnCours(prisma, panier.codePromo.id, utilisateurId);
  return { code: panier.codePromo.code, resultat: verifierCodePromo(panier.codePromo, { estAmi, enCours }) };
}

// Pourcentage de rabais à appliquer au récapitulatif (0 sans code valide)
export function pourcentageDuCode(code: CodePanier): number {
  return code?.resultat.succes ? code.resultat.pourcentage : 0;
}

// Liste de l'administration (#99), les plus récents d'abord
export async function listerCodesPromo(): Promise<CodePromo[]> {
  return prisma.codePromo.findMany({ orderBy: { creeLe: "desc" } });
}
