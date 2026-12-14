// Session Stripe Checkout de l'abonnement « Amis du Rûcher » (US-11, #78) : fonctions PURES (pas de
// « server-only », pas d'accès à la BD ni à Stripe), testées par Vitest. Les appels à Stripe sont
// dans src/lib/services/abonnement.ts.

import type { Abonnement, PlanAbonnement } from "@prisma/client";
import type Stripe from "stripe";

export const MESSAGE_DEJA_ABONNE =
  "Vous êtes déjà un Ami du Rûcher. Utilisez « Gérer mon abonnement » pour modifier votre abonnement.";

// Statuts de la BD pour lesquels le client a déjà un abonnement ouvert chez Stripe : actif (même
// annulé pour la fin de la période payée, RM-09 : il peut le réactiver dans le portail), en retard
// ou impayé. ANNULE et INCOMPLET permettent de s'abonner de nouveau (une seule ligne Abonnement par
// utilisateur, mise à jour au réabonnement par #79).
const STATUTS_DEJA_ABONNE: ReadonlySet<Abonnement["statut"]> = new Set(["ACTIF", "EN_RETARD", "IMPAYE"]);

// Statuts Stripe d'un abonnement qui bloque un 2e abonnement. Vérifiés chez Stripe en plus de la BD :
// le webhook de #79 peut ne pas être encore arrivé (deux onglets, retour rapide sur la page).
// « incomplete » (3-D Secure en attente) ne bloque pas : creerSessionAbonnement l'annule avant de
// créer la nouvelle session, sinon il resterait payable pendant 23 h (revue #153).
const STATUTS_STRIPE_OUVERTS: ReadonlySet<Stripe.Subscription.Status> = new Set([
  "active",
  "trialing",
  "past_due",
  "unpaid",
]);

// Refus de la nouvelle session (UC-07, scénario 1a), ou null si le client peut s'abonner.
export function refusAbonnement(params: {
  abonnement: Pick<Abonnement, "statut"> | null | undefined;
  statutsStripe: readonly Stripe.Subscription.Status[];
}): string | null {
  const { abonnement, statutsStripe } = params;
  if (abonnement && STATUTS_DEJA_ABONNE.has(abonnement.statut)) return MESSAGE_DEJA_ABONNE;
  if (statutsStripe.some((statut) => STATUTS_STRIPE_OUVERTS.has(statut))) return MESSAGE_DEJA_ABONNE;
  return null;
}

// Taux de taxes Stripe (TaxRate) à appliquer à l'abonnement (RM-17). En mode abonnement, Stripe
// n'accepte pas de lignes de taxes séparées comme pour une commande (#60) : la TPS et la TVQ sont
// des TaxRate créés une fois par « npm run stripe:taxes » (STRIPE_TAXE_TPS, STRIPE_TAXE_TVQ).
// Aucun taux sous le seuil de 30 000 $. Au-dessus, les deux sont obligatoires : on refuse plutôt
// que d'abonner le client sans les taxes.
// Les taux sont fixés à la création de l'abonnement; les renouvellements ne recalculent pas le
// seuil. Les paiements d'abonnement comptent toutefois dans les ventes de l'année (#111).
export function tauxTaxesAbonnement(
  percevoirTaxes: boolean,
  env: { tps?: string; tvq?: string },
): string[] {
  if (!percevoirTaxes) return [];
  // Format vérifié aussi : une valeur d'exemple copiée telle quelle (« txr_ » ou « txr_... ») serait
  // refusée par Stripe avec un message moins clair (revue #153)
  const valide = (taux?: string) => !!taux && /^txr_[A-Za-z0-9]+$/.test(taux);
  if (!valide(env.tps) || !valide(env.tvq)) {
    throw new Error(
      "STRIPE_TAXE_TPS ou STRIPE_TAXE_TVQ est absente ou invalide (txr_…) : lancez « npm run stripe:taxes » et ajoutez les deux lignes dans .env.",
    );
  }
  return [env.tps!, env.tvq!];
}

// Adresses de retour sur la page des Amis du Rûcher, avec la popup de confirmation ou d'abandon.
// {CHECKOUT_SESSION_ID} est remplacé par Stripe : la page vérifie que la session est bien un
// abonnement payé de l'utilisateur connecté avant de le remercier (revue #153).
export function adressesRetourAbonnement(origine: string): { success_url: string; cancel_url: string } {
  const base = origine.replace(/\/+$/, "");
  return {
    success_url: `${base}/amis-du-rucher?abonnement=succes&session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${base}/amis-du-rucher?abonnement=abandon`,
  };
}

// Paramètres de la session Checkout en mode abonnement. utilisateurId est placé dans les métadonnées
// de la session ET de l'abonnement : le webhook de #79 retrouve l'utilisateur à partir de
// checkout.session.completed comme de invoice.paid ou customer.subscription.*.
// Le prix vient du plan lu dans la base (#183) : price_data avec recurring, aucun identifiant price_…
// à configurer. tax_behavior exclusive : montant avant taxes, comme les TaxRate ajoutés (RM-17).
export function parametresSessionAbonnement(params: {
  clientStripeId: string;
  plan: Pick<PlanAbonnement, "nom" | "prixEnCents">;
  utilisateurId: string;
  tauxTaxes: string[];
  origine: string;
}): Stripe.Checkout.SessionCreateParams {
  const { clientStripeId, plan, utilisateurId, tauxTaxes, origine } = params;
  const metadata = { utilisateurId };
  return {
    mode: "subscription",
    customer: clientStripeId,
    line_items: [
      {
        quantity: 1,
        price_data: {
          currency: "cad",
          unit_amount: plan.prixEnCents,
          recurring: { interval: "month" },
          tax_behavior: "exclusive",
          product_data: { name: plan.nom },
        },
        ...(tauxTaxes.length > 0 && { tax_rates: tauxTaxes }),
      },
    ],
    client_reference_id: utilisateurId,
    metadata,
    subscription_data: { metadata, description: plan.nom },
    locale: "fr-CA",
    ...adressesRetourAbonnement(origine),
  };
}
