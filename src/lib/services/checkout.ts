import "server-only";

// Session Stripe Checkout d'une commande EN_ATTENTE (US-02, #60).
// Appelée par creerCommande APRÈS la transaction qui réserve le stock : on ne garde pas une
// transaction (et ses verrous sur les produits) ouverte pendant un appel réseau à Stripe.

import type { Commande, LigneCommande, Utilisateur } from "@prisma/client";
import { adressesRetourCheckout, expirationSessionCheckout, lignesCheckout } from "@/lib/checkout";
import { prisma } from "@/lib/prisma";
import { messageRefus } from "@/lib/refus";
import { clientStripeExistant } from "@/lib/services/client-stripe";
import { stripe } from "@/lib/stripe";

type CommandeAPayer = Pick<Commande, "id" | "numero" | "tpsEnCents" | "tvqEnCents" | "totalEnCents"> & {
  lignes: Pick<LigneCommande, "nomProduit" | "formatProduit" | "quantite" | "prixUnitaireEnCents" | "rabaisEnCents">[];
};

// Crée la session et l'enregistre dans la commande; renvoie l'adresse de la page de paiement.
// Lance une erreur si Stripe refuse ou si la commande n'est plus EN_ATTENTE : l'appelant libère
// alors la réservation.
export async function creerSessionCheckout(params: {
  commande: CommandeAPayer;
  utilisateur: Pick<Utilisateur, "id" | "courriel" | "stripeCustomerId">;
  origine: string;
  maintenant?: Date;
}): Promise<string> {
  const { commande, utilisateur, origine, maintenant = new Date() } = params;
  // orderId : même valeur, nom demandé par l'énoncé du Laboratoire 2 (#183); le code lit commandeId
  const metadata = { commandeId: commande.id, orderId: commande.id };
  // Client vérifié dans le compte Stripe de la clé : celui d'un autre compte ou d'un autre mode
  // (BD partagée) ferait refuser la session; il est alors oublié (revue #153)
  const clientStripeId = await clientStripeExistant(utilisateur);

  const session = await stripe().checkout.sessions.create(
    {
      mode: "payment",
      line_items: lignesCheckout(commande), // montants de la copie en BD seulement (RM-12)
      // Le webhook (#63, #64) retrouve la commande par metadata.commandeId
      metadata,
      client_reference_id: commande.id,
      // Aussi sur le paiement : charge.refunded (RM-04) ne reçoit que le PaymentIntent
      payment_intent_data: { metadata, description: `Commande n° ${commande.numero}` },
      // Client Stripe déjà connu (abonnement) ou, sinon, courriel prérempli
      ...(clientStripeId ? { customer: clientStripeId } : { customer_email: utilisateur.courriel }),
      expires_at: expirationSessionCheckout(maintenant), // RM-02 : réservation de 30 min
      locale: "fr-CA",
      ...adressesRetourCheckout(origine, commande.numero),
    },
    // Un nouvel essai de la même requête (réseau) ne crée pas une 2e session pour la commande
    { idempotencyKey: `checkout-${commande.id}` },
  );
  if (!session.url) throw new Error(`Session Stripe ${session.id} sans adresse de paiement.`);

  // Enregistre la session. expireLe suit l'expiration réelle de Stripe : la réservation dure
  // exactement aussi longtemps que la page de paiement (RM-02).
  // Conditionnel : si la commande a été annulée entre-temps (2e clic sur « Payer »), la session
  // est expirée tout de suite chez Stripe pour qu'elle ne puisse pas être payée.
  const { count } = await prisma.commande.updateMany({
    where: { id: commande.id, statut: "EN_ATTENTE" },
    data: { stripeCheckoutSessionId: session.id, expireLe: new Date(session.expires_at * 1000) },
  });
  if (count === 0) {
    await stripe().checkout.sessions.expire(session.id);
    throw new Error(`Commande ${commande.id} plus en attente : session ${session.id} expirée.`);
  }
  return session.url;
}

// Expire les sessions Stripe de commandes annulées (2e clic sur « Payer », RM-02) pour qu'elles ne
// puissent plus être payées. Une erreur (session déjà expirée, déjà payée, réseau) est journalisée
// sans bloquer la nouvelle commande : le webhook (#63) traite un paiement reçu pour une commande
// ANNULEE.
export async function expirerSessionsCheckout(sessionIds: string[]): Promise<void> {
  await Promise.all(
    sessionIds.map(async (id) => {
      try {
        await stripe().checkout.sessions.expire(id);
      } catch (erreur) {
        console.error(`Session Stripe ${id} d'une commande annulée non expirée :`, erreur);
      }
    }),
  );
}

// Retour de Stripe sans paiement (cancel_url, #68) : état de la commande du client pour la popup.
// - refus : motif du dernier refus de carte de la session (Stripe garde le client sur sa page après
//   un refus; il revient ici par le lien de retour), sinon null (simple abandon). Lu aussi pour une
//   commande déjà ANNULEE (session expirée pendant que le client restait chez Stripe, revue #152);
// - expireLe : fin de la réservation (RM-02), tant que la commande est EN_ATTENTE.
// Filtrée sur l'utilisateur connecté (RM-08). Si Stripe ne répond pas, on affiche l'abandon.
export async function etatPaiementNonFinalise(utilisateurId: string, numero: number) {
  const commande = await prisma.commande.findFirst({
    where: { numero, utilisateurId },
    select: { statut: true, expireLe: true, stripeCheckoutSessionId: true },
  });
  if (!commande) return null;

  let refus: string | null = null;
  const nonPayee = commande.statut === "EN_ATTENTE" || commande.statut === "ANNULEE";
  if (nonPayee && commande.stripeCheckoutSessionId) {
    try {
      const session = await stripe().checkout.sessions.retrieve(commande.stripeCheckoutSessionId, {
        expand: ["payment_intent"],
      });
      const intention = typeof session.payment_intent === "object" ? session.payment_intent : null;
      refus = messageRefus(intention?.last_payment_error);
    } catch (erreur) {
      console.error(`Lecture de la session Stripe de la commande ${numero} impossible :`, erreur);
    }
  }
  return { statut: commande.statut, expireLe: commande.expireLe, refus };
}
