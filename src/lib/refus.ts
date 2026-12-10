// Message clair d'un paiement refusé (US-05, #68). Fonction PURE, testée par Vitest.
//
// Stripe Checkout affiche lui-même l'erreur sur sa page et y garde le client : on ne revient sur le
// site que par le lien de retour (cancel_url). La page du panier lit alors la dernière erreur du
// PaymentIntent de la session (last_payment_error) et la traduit ici.
// Codes : https://docs.stripe.com/error-codes et https://docs.stripe.com/declines/codes

export type ErreurPaiement = { code?: string | null; decline_code?: string | null; type?: string | null };

const REESSAYER = "Réessayez avec une autre carte.";

// Refus de la banque (decline_code) : les plus courants; les autres ont le message général
const MESSAGES_REFUS: Record<string, string> = {
  insufficient_funds: "Fonds insuffisants, essayez une autre carte.",
  lost_card: `Cette carte a été déclarée perdue. ${REESSAYER}`,
  stolen_card: `Cette carte a été déclarée volée. ${REESSAYER}`,
  expired_card: `Cette carte est expirée. ${REESSAYER}`,
  incorrect_cvc: "Le code de sécurité (CVC) est incorrect. Vérifiez-le ou essayez une autre carte.",
  processing_error: "Une erreur est survenue pendant le traitement de la carte. Réessayez dans quelques instants.",
};

// Erreurs de Stripe (code) quand il n'y a pas de decline_code
const MESSAGES_CODE: Record<string, string> = {
  payment_intent_authentication_failure: `L'authentification de votre carte a échoué. ${REESSAYER}`,
  authentication_required: `Votre banque demande une authentification qui n'a pas été complétée. ${REESSAYER}`,
  expired_card: MESSAGES_REFUS.expired_card,
  incorrect_cvc: MESSAGES_REFUS.incorrect_cvc,
  processing_error: MESSAGES_REFUS.processing_error,
};

// Renvoie null s'il n'y a pas d'erreur de paiement (le client a seulement quitté la page de Stripe)
export function messageRefus(erreur: ErreurPaiement | null | undefined): string | null {
  if (!erreur) return null;
  if (erreur.decline_code && MESSAGES_REFUS[erreur.decline_code]) return MESSAGES_REFUS[erreur.decline_code];
  if (erreur.code && MESSAGES_CODE[erreur.code]) return MESSAGES_CODE[erreur.code];
  return `Votre carte a été refusée. ${REESSAYER}`;
}
