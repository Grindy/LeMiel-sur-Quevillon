import "server-only";

// Événements Stripe reçus par /api/webhooks/stripe (#62) : table des gestionnaires et branchement
// sur Prisma. La logique d'idempotence (RM-14) et des tâches lentes (ENF-07) est dans
// src/lib/idempotence-webhook.ts (pur, testé).

import type { Prisma } from "@prisma/client";
import type Stripe from "stripe";
import { traiterAvecIdempotence, type Gestionnaire } from "@/lib/idempotence-webhook";
import { prisma } from "@/lib/prisma";
import { analyserRemboursement } from "@/lib/remboursement";
import { stripe } from "@/lib/stripe";

export type GestionnaireStripe = Gestionnaire<Stripe.Event, Prisma.TransactionClient>;

// Un gestionnaire par type d'événement de la section 3.5 du cahier. Il ne fait que le travail de BD
// avec ctx.tx; les courriels passent par ctx.apres(). Ajouter le type aussi à la liste de
// scripts/ecouter-stripe.ts.
// À venir : checkout.session.completed (#63, #79), checkout.session.expired (#64), invoice.paid (#79),
// invoice.payment_failed (#83), customer.subscription.updated et .deleted (#82).
const gestionnaires: Partial<Record<Stripe.Event.Type, GestionnaireStripe>> = {
  "charge.refunded": traiterRemboursement,
};

// Remboursement manuel dans Stripe (RM-04, #88) : la commande payée passe à REMBOURSEE, ce qui la
// retire du rapport annuel (US-16) et des ventes du seuil de taxes (RM-17). Les produits ne sont PAS
// remis en stock (ils ont été livrés ou sont traités à la main). Un remboursement partiel, ou celui
// d'un paiement qui n'est pas une commande (ex. abonnement), ne change rien.
async function traiterRemboursement(evenement: Stripe.Event, { tx }: { tx: Prisma.TransactionClient }) {
  const paiement = evenement.data.object as Stripe.Charge;
  const analyse = analyserRemboursement(paiement);
  if (analyse.type === "partiel") {
    console.warn(
      `Webhook Stripe : remboursement partiel de ${paiement.id} (${analyse.montantRembourseEnCents} sur ${analyse.montantEnCents} cents), commande inchangée.`,
    );
    return;
  }

  const { paymentIntentId } = analyse;
  let { commandeId } = analyse;

  // Seulement depuis PAYEE : une commande déjà remboursée (événement renvoyé) ne change pas
  const marquer = async (correspondances: Prisma.CommandeWhereInput[]) =>
    correspondances.length === 0
      ? 0
      : (await tx.commande.updateMany({ where: { statut: "PAYEE", OR: correspondances }, data: { statut: "REMBOURSEE" } }))
          .count;

  let count = await marquer([
    ...(paymentIntentId ? [{ stripePaymentIntentId: paymentIntentId }] : []),
    ...(commandeId ? [{ id: commandeId }] : []),
  ]);

  // Secours : metadata.commandeId est placé sur le PaymentIntent (#60); s'il n'est pas recopié sur le
  // paiement et que le PaymentIntent n'est pas encore enregistré dans la commande, on le lit chez Stripe.
  if (count === 0 && paymentIntentId && !commandeId) {
    const intention = await stripe().paymentIntents.retrieve(paymentIntentId);
    commandeId = intention.metadata.commandeId || null;
    if (commandeId) count = await marquer([{ id: commandeId }]);
  }

  if (count === 0) {
    console.warn(`Webhook Stripe : aucune commande payée pour le remboursement de ${paiement.id}.`);
  }
}

export function traiterEvenementStripe(evenement: Stripe.Event) {
  return traiterAvecIdempotence(evenement, gestionnaires, (travail) => prisma.$transaction(travail));
}
