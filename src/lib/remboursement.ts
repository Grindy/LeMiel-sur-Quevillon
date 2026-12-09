// Remboursement manuel dans Stripe (RM-04, #88) : lecture de l'événement charge.refunded.
// Fonctions PURES, testées par Vitest; le changement de statut en BD est dans src/lib/webhooks-stripe.ts.

// Champs utiles du paiement (Stripe.Charge) : on ne dépend pas du type complet de Stripe pour les tests
export type PaiementRembourse = {
  id: string;
  amount: number;
  amount_refunded: number;
  refunded: boolean;
  payment_intent: string | { id: string } | null;
  metadata: Record<string, string> | null;
};

export type AnalyseRemboursement =
  // Remboursé en totalité : la commande passe à REMBOURSEE
  | { type: "total"; paymentIntentId: string | null; commandeId: string | null }
  // Remboursement partiel : la commande reste PAYEE (elle compte toujours dans le rapport annuel)
  | { type: "partiel"; montantRembourseEnCents: number; montantEnCents: number };

// Une commande est REMBOURSEE seulement si tout le paiement est remboursé. Le cahier ne prévoit aucun
// remboursement partiel (RM-04 : aucun remboursement sur le site, remboursement manuel au cas par cas).
// Pour retrouver la commande : le PaymentIntent (Commande.stripePaymentIntentId, enregistré au
// paiement par #63) ou metadata.commandeId (placé sur le PaymentIntent par la session Checkout, #60).
export function analyserRemboursement(paiement: PaiementRembourse): AnalyseRemboursement {
  if (!paiement.refunded || paiement.amount_refunded < paiement.amount) {
    return { type: "partiel", montantRembourseEnCents: paiement.amount_refunded, montantEnCents: paiement.amount };
  }
  const intention = paiement.payment_intent;
  return {
    type: "total",
    paymentIntentId: typeof intention === "string" ? intention : (intention?.id ?? null),
    commandeId: paiement.metadata?.commandeId || null,
  };
}
