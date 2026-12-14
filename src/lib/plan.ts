// Plan d'abonnement affiché et facturé (#181) : fonction PURE (pas de « server-only », pas d'accès à la
// BD), testée par Vitest. La lecture est dans src/lib/services/plans.ts.

import type { PlanAbonnement } from "@prisma/client";
import { calculerLigne } from "@/lib/taxes";

// PlanAbonnement.cle du seul plan offert (RM-09 : un abonnement par utilisateur)
export const CLE_PLAN_AMIS = "amis-du-rucher";

export type TarifPlan = { prixEnCents: number; tpsEnCents: number; tvqEnCents: number; totalEnCents: number };

// Prix mensuel du plan avec la TPS et la TVQ (l'abonnement est taxable, section 3.3 du cahier) :
// 3,00 $ + 0,15 $ + 0,30 $ = 3,45 $. Même calcul que le panier (RM-13).
export function tarifPlan(plan: Pick<PlanAbonnement, "prixEnCents">): TarifPlan {
  const { tpsEnCents, tvqEnCents, totalEnCents } = calculerLigne({
    prixUnitaireEnCents: plan.prixEnCents,
    quantite: 1,
    statutTaxe: "TAXABLE",
  });
  return { prixEnCents: plan.prixEnCents, tpsEnCents, tvqEnCents, totalEnCents };
}
