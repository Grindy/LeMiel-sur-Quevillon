import "server-only";

// Événements Stripe reçus par /api/webhooks/stripe (#62) : table des gestionnaires et branchement
// sur Prisma. La logique d'idempotence (RM-14) et des tâches lentes (ENF-07) est dans
// src/lib/idempotence-webhook.ts (pur, testé).

import type { Prisma } from "@prisma/client";
import type Stripe from "stripe";
import { traiterAvecIdempotence, type ContexteEvenement, type Gestionnaire } from "@/lib/idempotence-webhook";
import { courrielLivraison, envoyerCourriel } from "@/lib/courriel";
import { genererRecu } from "@/lib/courriels/recu";
import { analyserSessionTerminee } from "@/lib/paiement";
import { prisma } from "@/lib/prisma";
import { analyserRemboursement } from "@/lib/remboursement";
import { libererReservation, reserverDeNouveau } from "@/lib/services/reservation";
import { stripe } from "@/lib/stripe";

export type GestionnaireStripe = Gestionnaire<Stripe.Event, Prisma.TransactionClient>;

// Un gestionnaire par type d'événement de la section 3.5 du cahier. Il ne fait que le travail de BD
// avec ctx.tx; les courriels passent par ctx.apres(). Ajouter le type aussi à la liste de
// scripts/ecouter-stripe.ts.
// À venir : checkout.session.completed en mode abonnement (#79), invoice.paid (#79),
// invoice.payment_failed (#83), customer.subscription.updated et .deleted (#82).
const gestionnaires: Partial<Record<Stripe.Event.Type, GestionnaireStripe>> = {
  "checkout.session.completed": traiterPaiementCommande,
  "checkout.session.expired": traiterSessionExpiree,
  "charge.refunded": traiterRemboursement,
};

// Session de paiement expirée (RM-02, #64) : 30 min sans paiement, ou session expirée par le site
// (2e « Payer », #60). La commande EN_ATTENTE passe à ANNULEE et ses produits reviennent en stock.
// Sans effet si elle est déjà annulée (2e « Payer ») ou payée : libererReservation ne change que
// les commandes EN_ATTENTE, donc le stock n'est jamais remis deux fois.
async function traiterSessionExpiree(evenement: Stripe.Event, { tx }: ContexteEvenement<Prisma.TransactionClient>) {
  const session = evenement.data.object as Stripe.Checkout.Session;
  if (session.mode !== "payment") return; // abonnement : rien n'est réservé
  const commandeId = session.metadata?.commandeId || session.client_reference_id;
  if (!commandeId) return;
  await libererReservation(tx, commandeId);
}

// Paiement d'une commande confirmé par Stripe (US-02, #63, RM-15 : seulement par ce webhook signé).
// - Commande EN_ATTENTE : PAYEE, payeeLe = moment du paiement, identifiants Stripe enregistrés, panier
//   du client vidé (et son code promo retiré, consommé par la commande). Le stock a déjà été retiré
//   à la réservation (#59) : rien à changer.
// - Commande ANNULEE (session payée juste avant son expiration, ou ancien onglet malgré
//   l'expiration de la session) : son stock a été remis. On le réserve de nouveau; s'il manque, le
//   client est remboursé automatiquement pour ne jamais vendre plus que le stock (RM-01).
// - Commande déjà PAYEE ou REMBOURSEE : rien (événement en double, déjà couvert par RM-14).
// - Après la validation de la transaction (ctx.apres, ENF-07) : reçu au client (US-04, #72) et copie
//   au bénévole livreur (US-07, #73). Chaque courriel a sa clé d'idempotence chez Resend : un
//   événement rejoué (#74) n'en envoie pas un deuxième.
async function traiterPaiementCommande(
  evenement: Stripe.Event,
  { tx, apres }: ContexteEvenement<Prisma.TransactionClient>,
) {
  const session = evenement.data.object as Stripe.Checkout.Session;
  const analyse = analyserSessionTerminee(session);
  if (analyse.type !== "payee") {
    if (analyse.type === "sans-commande") {
      console.warn(`Webhook Stripe : session ${session.id} payée sans commande associée.`);
    }
    return;
  }

  const { commandeId, sessionId, paymentIntentId } = analyse;
  const commande = await tx.commande.findUnique({
    where: { id: commandeId },
    select: { id: true, numero: true, statut: true, utilisateurId: true },
  });
  if (!commande) {
    console.warn(`Webhook Stripe : commande ${commandeId} de la session ${sessionId} introuvable.`);
    return;
  }
  if (commande.statut === "PAYEE" || commande.statut === "REMBOURSEE") return;

  const identifiants = { stripeCheckoutSessionId: sessionId, stripePaymentIntentId: paymentIntentId };

  if (commande.statut === "ANNULEE" && !(await reserverDeNouveau(tx, commande.id))) {
    // Plus assez de stock : remboursement complet. Appel à Stripe DANS la transaction : s'il
    // échoue, rien n'est enregistré et Stripe renverra l'événement; la clé d'idempotence empêche un
    // 2e remboursement. charge.refunded (#88) ne changera rien : la commande n'est pas PAYEE.
    if (!paymentIntentId) {
      // Ne devrait pas arriver en mode payment. Lever une erreur ferait renvoyer l'événement sans
      // fin : on le journalise pour un remboursement à la main dans Stripe (revue #152).
      console.error(
        `Webhook Stripe : commande n° ${commande.numero} payée après annulation, stock insuffisant, mais session ${sessionId} sans PaymentIntent : rembourser à la main dans Stripe.`,
      );
      return;
    }
    try {
      await stripe().refunds.create(
        { payment_intent: paymentIntentId, metadata: { commandeId: commande.id, raison: "stock-insuffisant" } },
        { idempotencyKey: `remboursement-${commande.id}` },
      );
    } catch (erreur) {
      // Déjà remboursé (essai précédent dont l'écriture en BD a échoué, après les 24 h de la clé
      // d'idempotence) : c'est le résultat voulu, on enregistre REMBOURSEE au lieu d'échouer en boucle
      if ((erreur as { code?: string }).code !== "charge_already_refunded") throw erreur;
    }
    await tx.commande.update({ where: { id: commande.id }, data: { statut: "REMBOURSEE", ...identifiants } });
    console.warn(`Webhook Stripe : commande n° ${commande.numero} payée après annulation, stock insuffisant : remboursée.`);
    return;
  }

  // Conditionnel sur le statut LU au départ (revue #152) : si un 2e « Payer » (creerCommande →
  // libererReservation) a annulé la commande et remis son stock depuis la lecture, elle n'est plus
  // EN_ATTENTE et rien n'est écrit. L'erreur annule la transaction et Stripe renverra l'événement :
  // au nouvel essai, la commande est lue ANNULEE et son stock est réservé de nouveau (RM-01).
  const { count } = await tx.commande.updateMany({
    where: { id: commande.id, statut: commande.statut },
    data: { statut: "PAYEE", payeeLe: new Date(evenement.created * 1000), ...identifiants },
  });
  if (count === 0) {
    throw new Error(`Commande ${commande.id} modifiée pendant le traitement du paiement : Stripe réessaiera.`);
  }

  // Panier vidé : les produits sont achetés (le code promo a été copié dans la commande, RM-10)
  const panier = await tx.panier.findUnique({ where: { utilisateurId: commande.utilisateurId }, select: { id: true } });
  if (panier) {
    await tx.produitPanier.deleteMany({ where: { panierId: panier.id } });
    await tx.panier.update({ where: { id: panier.id }, data: { codePromoId: null } });
  }

  // Données du reçu lues dans la transaction (commande telle que payée), envoi après la validation
  const payee = await tx.commande.findUniqueOrThrow({
    where: { id: commande.id },
    include: {
      lignes: { orderBy: { nomProduit: "asc" } },
      codePromo: { select: { code: true } },
      utilisateur: { select: { prenom: true, courriel: true, anonymiseLe: true } },
    },
  });
  // Compte supprimé (US-28) entre le paiement et le webhook : le courriel de la fiche est déjà la
  // valeur neutre. On prend celui saisi dans Stripe Checkout, sinon aucun reçu (revue #152).
  const courrielClient = payee.utilisateur.anonymiseLe
    ? (session.customer_details?.email ?? null)
    : payee.utilisateur.courriel;
  const client = { prenom: payee.utilisateur.prenom, courriel: courrielClient ?? "inconnu" };
  const codePromo = payee.codePromo?.code;

  // Deux tâches séparées : l'échec de l'une n'empêche pas l'autre (chacune est journalisée)
  if (courrielClient) {
    apres(async () => {
      const recu = genererRecu(payee, client, { codePromo });
      await envoyerCourriel({ a: courrielClient, ...recu, cleIdempotence: `recu-${payee.id}` });
    });
  }
  apres(async () => {
    const copie = genererRecu(payee, client, { codePromo, pourLivreur: true });
    await envoyerCourriel({
      a: courrielLivraison(),
      ...copie,
      repondreA: courrielClient ?? undefined, // le bénévole peut répondre directement au client
      cleIdempotence: `livraison-${payee.id}`,
    });
  });
}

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
