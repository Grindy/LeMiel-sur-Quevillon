import "server-only";

// Lecture du plan d'abonnement « Amis du Rûcher » (#181). Calcul du prix avec taxes : src/lib/plan.ts.

import type { PlanAbonnement, Prisma } from "@prisma/client";
import { CLE_PLAN_AMIS } from "@/lib/plan";
import { prisma } from "@/lib/prisma";
import { ventesBrutesAnnee } from "@/lib/services/ventes";
import { anneeCivile, doitPercevoirTaxes } from "@/lib/taxes";

// null si le plan n'existe pas ou n'est plus offert (actif = false)
export async function obtenirPlanAmis(
  client: Prisma.TransactionClient | typeof prisma = prisma,
): Promise<PlanAbonnement | null> {
  return client.planAbonnement.findFirst({ where: { cle: CLE_PLAN_AMIS, actif: true } });
}

// Taxes de l'abonnement selon le seuil de 30 000 $ (RM-17), avec le prix mensuel comme montant de la
// vente. Même réponse pour la page de tarifs et pour la session de paiement.
export async function taxesSurPlan(plan: Pick<PlanAbonnement, "prixEnCents">, maintenant: Date = new Date()): Promise<boolean> {
  return doitPercevoirTaxes({
    ventesAnneeEnCents: await ventesBrutesAnnee(anneeCivile(maintenant)),
    commandeEnCents: plan.prixEnCents,
  });
}
