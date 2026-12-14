// Paiement confirmé par Stripe (US-02, #63) : lecture de l'événement checkout.session.completed.
// Fonction PURE, testée par Vitest; les écritures en BD sont dans src/lib/webhooks-stripe.ts.

// Champs utiles de la session (Stripe.Checkout.Session) : on ne dépend pas du type complet de Stripe
export type SessionTerminee = {
  id: string;
  mode: string; // "payment", "subscription" ou "setup"
  payment_status: string; // "paid", "unpaid" ou "no_payment_required"
  currency: string | null;
  amount_total: number | null; // en cents
  payment_intent: string | { id: string } | null;
  client_reference_id: string | null;
  metadata: Record<string, string> | null;
};

export type AnalysePaiement =
  | {
      type: "payee";
      commandeId: string;
      sessionId: string;
      paymentIntentId: string | null;
      devise: string | null;
      montantEnCents: number | null;
    }
  // Session d'abonnement : traitée par traiterSessionAbonnement (src/lib/webhooks-stripe.ts, #79)
  | { type: "abonnement" }
  // Paiement pas encore reçu (moyen de paiement différé) : rien à faire, la carte est toujours « paid »
  | { type: "non-payee" }
  // Session qui ne vient pas de notre site (ex. créée à la main dans le tableau de bord)
  | { type: "sans-commande" };

// La commande est retrouvée par metadata.commandeId, sinon client_reference_id : les deux sont
// placés par creerSessionCheckout (#60).
export function analyserSessionTerminee(session: SessionTerminee): AnalysePaiement {
  if (session.mode === "subscription") return { type: "abonnement" };
  if (session.payment_status !== "paid") return { type: "non-payee" };

  const commandeId = session.metadata?.commandeId || session.client_reference_id || null;
  if (!commandeId) return { type: "sans-commande" };

  const intention = session.payment_intent;
  return {
    type: "payee",
    commandeId,
    sessionId: session.id,
    paymentIntentId: typeof intention === "string" ? intention : (intention?.id ?? null),
    devise: session.currency,
    montantEnCents: session.amount_total,
  };
}

// Le montant payé doit être exactement le total enregistré, en dollars canadiens (#172) : sinon la
// commande n'est pas marquée PAYEE, même si la session porte son identifiant, et le client est remboursé
// (rembourserCommande, src/lib/webhooks-stripe.ts).
export function paiementConforme(
  paiement: { devise: string | null; montantEnCents: number | null },
  totalEnCents: number,
): boolean {
  return paiement.devise === "cad" && paiement.montantEnCents === totalEnCents;
}
