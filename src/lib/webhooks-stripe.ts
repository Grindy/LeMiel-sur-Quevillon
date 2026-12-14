import "server-only";

// Événements Stripe reçus par /api/webhooks/stripe (#62) : table des gestionnaires et branchement
// sur Prisma. La logique d'idempotence (RM-14) et des tâches lentes (ENF-07) est dans
// src/lib/idempotence-webhook.ts (pur, testé).

import type { Prisma } from "@prisma/client";
import type Stripe from "stripe";
import {
  abonnementDeFacture,
  avisEchecPaiement,
  decisionEnregistrement,
  graceAFixer,
  donneesAbonnement,
  paiementAbonnement,
  recuAbonnement,
  type DonneesAbonnement,
} from "@/lib/abonnement-stripe";
import { traiterAvecIdempotence, type ContexteEvenement, type Gestionnaire } from "@/lib/idempotence-webhook";
import { utilisationsDepassees } from "@/lib/code-promo";
import { envoyerCourriel } from "@/lib/courriel";
import { genererRecuAbonnement } from "@/lib/courriels/recu-abonnement";
import { analyserSessionTerminee, paiementConforme } from "@/lib/paiement";
import { prisma } from "@/lib/prisma";
import { analyserRemboursement } from "@/lib/remboursement";
import { envoyerCourrielsCommande } from "@/lib/services/courriels-commande";
import { libererReservation, reserverDeNouveau } from "@/lib/services/reservation";
import { stripe } from "@/lib/stripe";
import { genererAvisEchecPaiement } from "@/lib/courriels/echec-paiement";

export type GestionnaireStripe = Gestionnaire<Stripe.Event, Prisma.TransactionClient>;

// Un gestionnaire par type d'événement de la section 3.5 du cahier. Il ne fait que le travail de BD
// avec ctx.tx; les courriels passent par ctx.apres(). Ajouter le type aussi à la liste de
// scripts/ecouter-stripe.ts.
const gestionnaires: Partial<Record<Stripe.Event.Type, GestionnaireStripe>> = {
  "checkout.session.completed": traiterSessionTerminee,
  "checkout.session.expired": traiterSessionExpiree,
  "invoice.paid": traiterFacturePayee,
  "invoice.payment_failed": traiterFactureRefusee,
  "customer.subscription.updated": traiterAbonnementModifie,
  "customer.subscription.deleted": traiterAbonnementModifie,
  "charge.refunded": traiterRemboursement,
};

// Session Checkout terminée : paiement d'une commande (#63) ou abonnement (#79)
function traiterSessionTerminee(evenement: Stripe.Event, ctx: ContexteEvenement<Prisma.TransactionClient>) {
  const session = evenement.data.object as Stripe.Checkout.Session;
  return session.mode === "subscription" ? traiterSessionAbonnement(session, ctx) : traiterPaiementCommande(evenement, ctx);
}

// ─── Abonnement « Amis du Rûcher » (US-11, #79) ─────────────────────────────────────────────────
// Les deux événements relisent l'abonnement chez Stripe et enregistrent son état actuel
// (src/lib/abonnement-stripe.ts) : l'ordre d'arrivée ne change rien (invoice.paid arrive souvent
// avant checkout.session.completed), et un événement rejoué réécrit les mêmes valeurs.

// Abonnement payé dans Stripe Checkout (UC-07, étape 4)
async function traiterSessionAbonnement(
  session: Stripe.Checkout.Session,
  { tx }: ContexteEvenement<Prisma.TransactionClient>,
) {
  const abonnementId = typeof session.subscription === "string" ? session.subscription : session.subscription?.id;
  if (!abonnementId) {
    console.warn(`Webhook Stripe : session d'abonnement ${session.id} sans abonnement.`);
    return;
  }
  await synchroniserAbonnement(tx, abonnementId);
}

// Facture d'abonnement payée (UC-07, étape 5) : premier paiement ou renouvellement mensuel. La
// période est prolongée et un abonnement EN_RETARD redevient ACTIF (US-13, critère 2). Notre reçu
// est envoyé à chaque paiement (variante de bienvenue au premier); les reçus de Stripe restent
// désactivés : un seul reçu par paiement (docs/stripe.md, section 7). Rejoué par Stripe, l'événement
// n'est pas retraité (RM-14), et la clé d'idempotence de Resend bloque un 2e envoi pendant 24 h.
// Le paiement est aussi ajouté aux ventes de l'année du seuil de taxes (RM-17, #111), avant la
// relecture de l'abonnement : il compte même si l'utilisateur est introuvable ou l'abonnement ignoré.
async function traiterFacturePayee(evenement: Stripe.Event, { tx, apres }: ContexteEvenement<Prisma.TransactionClient>) {
  const facture = evenement.data.object as Stripe.Invoice;
  const abonnementId = abonnementDeFacture(facture);
  if (!abonnementId) return; // facture qui ne vient pas d'un abonnement

  const paiement = paiementAbonnement(facture, evenement.created);
  if (paiement) {
    // Une ligne par facture : un événement rejoué sous un autre identifiant ne compte pas deux fois
    await tx.paiementAbonnement.upsert({
      where: { stripeInvoiceId: paiement.stripeInvoiceId },
      create: paiement,
      update: {},
    });
  }

  const enregistre = await synchroniserAbonnement(tx, abonnementId);
  if (!enregistre) return;

  const { utilisateur, donnees } = enregistre;
  // Reçu seulement pour le 1er paiement et les renouvellements (pas pour un changement de prix ou
  // une facture à 0 $, revue #157)
  const typeRecu = recuAbonnement(facture);
  if (!typeRecu) {
    console.info(
      `Webhook Stripe : facture ${facture.id} (${facture.billing_reason}, ${facture.total} cents) enregistrée sans reçu.`,
    );
    return;
  }
  // Compte supprimé (US-28) : le courriel de la fiche est la valeur neutre; on prend celui de Stripe
  const courriel = utilisateur.anonymiseLe ? facture.customer_email : utilisateur.courriel;
  if (!courriel) return;

  const sousTotalEnCents = facture.total_excluding_tax ?? facture.subtotal;
  const recu = genererRecuAbonnement(
    {
      numeroFacture: facture.number,
      payeeLe: new Date((facture.status_transitions.paid_at ?? evenement.created) * 1000),
      sousTotalEnCents,
      taxesEnCents: facture.total - sousTotalEnCents,
      totalEnCents: facture.total,
      finPeriode: donnees.finPeriodeCourante,
      urlFacture: facture.hosted_invoice_url ?? null,
    },
    { prenom: utilisateur.prenom, courriel },
    { bienvenue: typeRecu === "bienvenue" },
  );
  apres(async () => {
    await envoyerCourriel({ a: courriel, ...recu, cleIdempotence: `recu-abonnement-${facture.id}` });
  });
}

// Paiement mensuel refusé (US-13, #83, UC-08 5a) : l'abonnement est relu chez Stripe (past_due →
// EN_RETARD) et sa grâce de 7 jours commence (graceAFixer, RM-05), si customer.subscription.updated
// ne l'a pas déjà fait. Au premier refus d'un renouvellement seulement (avisEchecPaiement), le client
// reçoit un avis avec la fin de la grâce. Les relances de Stripe (#84) refont cet événement sans
// nouvel avis; un paiement réussi (invoice.paid) remet l'abonnement ACTIF et efface la grâce; après
// le dernier essai, Stripe annule l'abonnement (customer.subscription.deleted → ANNULE).
async function traiterFactureRefusee(evenement: Stripe.Event, { tx, apres }: ContexteEvenement<Prisma.TransactionClient>) {
  const facture = evenement.data.object as Stripe.Invoice;
  const abonnementId = abonnementDeFacture(facture);
  if (!abonnementId) return; // facture qui ne vient pas d'un abonnement

  const enregistre = await synchroniserAbonnement(tx, abonnementId);
  if (!enregistre) return;

  const { utilisateur, donnees, graceJusquA } = enregistre;
  if (!avisEchecPaiement(facture, donnees.statut)) return;
  // Compte supprimé (US-28) : son abonnement a été annulé, mais on suit la même règle que le reçu
  const courriel = utilisateur.anonymiseLe ? facture.customer_email : utilisateur.courriel;
  if (!courriel) return;

  const avis = genererAvisEchecPaiement(
    { totalEnCents: facture.amount_due, graceJusquA, urlFacture: facture.hosted_invoice_url ?? null },
    { prenom: utilisateur.prenom, courriel },
  );
  apres(async () => {
    await envoyerCourriel({ a: courriel, ...avis, cleIdempotence: `echec-abonnement-${facture.id}` });
  });
}

// Abonnement modifié ou terminé chez Stripe (US-12, #82) :
// - customer.subscription.updated : annulation demandée dans le portail (annuleFinPeriode, RM-09 :
//   le client reste Ami du Rûcher jusqu'à la fin de la période payée) ou reprise de l'abonnement,
//   changement de statut (en retard, impayé, de nouveau actif);
// - customer.subscription.deleted : fin de la période après une annulation, ou annulation après
//   l'échec de toutes les relances (#84) → ANNULE, le client n'est plus Ami du Rûcher.
// Même traitement que les autres événements : l'état actuel est relu chez Stripe (un abonnement
// annulé se relit encore). Un vieil abonnement fermé ne remplace pas un réabonnement
// (decisionEnregistrement).
async function traiterAbonnementModifie(evenement: Stripe.Event, { tx }: ContexteEvenement<Prisma.TransactionClient>) {
  const abonnement = evenement.data.object as Stripe.Subscription;
  await synchroniserAbonnement(tx, abonnement.id);
}

// Relit l'abonnement chez Stripe et l'enregistre dans la ligne Abonnement de son utilisateur (une
// seule par utilisateur, remplacée au réabonnement). Renvoie null si rien n'est enregistré : statut
// inconnu, utilisateur introuvable ou ancien abonnement fermé (decisionEnregistrement). Ces cas sont
// journalisés sans erreur : lever une erreur ferait renvoyer l'événement par Stripe sans fin.
async function synchroniserAbonnement(
  tx: Prisma.TransactionClient,
  abonnementId: string,
): Promise<{
  utilisateur: { id: string; prenom: string; courriel: string; anonymiseLe: Date | null };
  donnees: DonneesAbonnement;
  graceJusquA: Date | null; // valeur enregistrée (fixée par cet événement ou un précédent)
} | null> {
  // Appel à Stripe dans la transaction : traiterEvenementStripe lui donne un délai plus long que les
  // 5 s par défaut de Prisma (revue #157)
  const abonnement = await stripe().subscriptions.retrieve(abonnementId);

  // metadata.utilisateurId est placé par #78 (session et abonnement); sinon le client Stripe
  const selection = { id: true, prenom: true, courriel: true, anonymiseLe: true } as const;
  const utilisateurId = abonnement.metadata?.utilisateurId;
  const clientId = typeof abonnement.customer === "string" ? abonnement.customer : abonnement.customer.id;
  const utilisateur =
    (utilisateurId && (await tx.utilisateur.findUnique({ where: { id: utilisateurId }, select: selection }))) ||
    (await tx.utilisateur.findUnique({ where: { stripeCustomerId: clientId }, select: selection }));
  if (!utilisateur) {
    console.warn(`Webhook Stripe : aucun utilisateur pour l'abonnement ${abonnementId} (client ${clientId}).`);
    return null;
  }

  // Une seule mise à jour à la fois par utilisateur (revue #157) : sans verrou, un événement tardif
  // de l'ancien abonnement annulé et le paiement du réabonnement, traités en même temps, liraient
  // tous deux « aucune ligne » et le dernier écrit (ANNULE) effacerait le réabonnement actif.
  await tx.$queryRaw`SELECT id FROM "Utilisateur" WHERE id = ${utilisateur.id} FOR UPDATE`;
  const existant = await tx.abonnement.findUnique({
    where: { utilisateurId: utilisateur.id },
    select: { stripeSubscriptionId: true, stripePriceId: true, graceJusquA: true },
  });
  const prixConnu = existant?.stripeSubscriptionId === abonnement.id ? existant.stripePriceId : undefined;
  const donnees = donneesAbonnement(abonnement, prixConnu);
  if (!donnees) {
    console.warn(`Webhook Stripe : abonnement ${abonnementId} au statut « ${abonnement.status} » non pris en charge.`);
    return null;
  }
  if (decisionEnregistrement(existant, donnees) === "ignorer") {
    console.warn(
      existant
        ? `Webhook Stripe : abonnement ${abonnementId} (${donnees.statut}) ignoré, l'utilisateur ${utilisateur.id} a déjà l'abonnement ${existant.stripeSubscriptionId}.`
        : `Webhook Stripe : abonnement ${abonnementId} (${donnees.statut}) jamais payé, rien n'est enregistré pour l'utilisateur ${utilisateur.id}.`,
    );
    return null;
  }
  // Premier passage à EN_RETARD : début de la grâce de 7 jours (RM-05, revue #159)
  const grace = graceAFixer(existant, donnees);
  if (grace) donnees.graceJusquA = grace;

  const ligne = await tx.abonnement.upsert({
    where: { utilisateurId: utilisateur.id },
    create: { utilisateurId: utilisateur.id, ...donnees },
    // graceJusquA n'est effacée que si l'abonnement est ACTIF (donneesAbonnement) et n'est fixée
    // qu'au premier passage à EN_RETARD (graceAFixer); sinon elle n'est pas touchée
    update: donnees,
    select: { graceJusquA: true },
  });
  return { utilisateur, donnees, graceJusquA: ligne.graceJusquA };
}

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

// Remboursement complet d'une commande payée qu'on ne peut pas honorer (stock insuffisant après
// annulation, ou montant ou devise non conforme, #172) : la commande passe à REMBOURSEE.
// Appel à Stripe DANS la transaction : s'il échoue, rien n'est enregistré et Stripe renverra
// l'événement; la clé d'idempotence empêche un 2e remboursement. charge.refunded (#88) ne changera
// rien : la commande n'est pas PAYEE. remettreStock : une commande encore EN_ATTENTE est d'abord
// annulée et son stock remis (libererReservation, sans effet si elle est déjà ANNULEE).
// Renvoie false, sans rien écrire, si la session n'a pas de PaymentIntent.
async function rembourserCommande(
  tx: Prisma.TransactionClient,
  commande: { id: string; numero: number },
  sessionId: string,
  paymentIntentId: string | null,
  options: {
    raison: "stock-insuffisant" | "montant-non-conforme";
    remettreStock: boolean;
    identifiants: { stripeCheckoutSessionId: string; stripePaymentIntentId: string | null };
  },
): Promise<boolean> {
  if (!paymentIntentId) {
    // Ne devrait pas arriver en mode payment. Lever une erreur ferait renvoyer l'événement sans
    // fin : on le journalise pour un remboursement à la main dans Stripe (revue #152).
    console.error(
      `Webhook Stripe : commande n° ${commande.numero} à rembourser (${options.raison}), mais session ${sessionId} sans PaymentIntent : rembourser à la main dans Stripe.`,
    );
    return false;
  }
  try {
    await stripe().refunds.create(
      { payment_intent: paymentIntentId, metadata: { commandeId: commande.id, raison: options.raison } },
      { idempotencyKey: `remboursement-${commande.id}` },
    );
  } catch (erreur) {
    // Déjà remboursé (essai précédent dont l'écriture en BD a échoué, après les 24 h de la clé
    // d'idempotence) : c'est le résultat voulu, on enregistre REMBOURSEE au lieu d'échouer en boucle
    if ((erreur as { code?: string }).code !== "charge_already_refunded") throw erreur;
  }
  if (options.remettreStock) await libererReservation(tx, commande.id);
  await tx.commande.update({ where: { id: commande.id }, data: { statut: "REMBOURSEE", ...options.identifiants } });
  return true;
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
    select: { id: true, numero: true, statut: true, utilisateurId: true, codePromoId: true, totalEnCents: true },
  });
  if (!commande) {
    console.warn(`Webhook Stripe : commande ${commandeId} de la session ${sessionId} introuvable.`);
    return;
  }
  if (commande.statut === "PAYEE" || commande.statut === "REMBOURSEE") return;

  const identifiants = { stripeCheckoutSessionId: sessionId, stripePaymentIntentId: paymentIntentId };

  // Devise et montant vérifiés avant de marquer la commande payée (#172). Ne devrait pas arriver : la
  // session est créée à partir de la commande. Le client a pourtant payé : il est remboursé
  // automatiquement (revue #186) plutôt que de laisser l'argent prélevé sans commande. Une commande
  // EN_ATTENTE est annulée et son stock remis; une commande ANNULEE l'a déjà été.
  if (!paiementConforme(analyse, commande.totalEnCents)) {
    const remboursee = await rembourserCommande(tx, commande, sessionId, paymentIntentId, {
      raison: "montant-non-conforme",
      remettreStock: true,
      identifiants,
    });
    console.error(
      `Webhook Stripe : session ${sessionId} payée ${analyse.montantEnCents} ${analyse.devise}, mais la commande n° ${commande.numero} vaut ${commande.totalEnCents} cad : commande NON marquée payée${remboursee ? ", client remboursé" : ""}.`,
    );
    return;
  }

  if (commande.statut === "ANNULEE" && !(await reserverDeNouveau(tx, commande.id))) {
    // Plus assez de stock : remboursement complet (RM-01)
    const remboursee = await rembourserCommande(tx, commande, sessionId, paymentIntentId, {
      raison: "stock-insuffisant",
      remettreStock: false,
      identifiants,
    });
    if (remboursee) {
      console.warn(`Webhook Stripe : commande n° ${commande.numero} payée après annulation, stock insuffisant : remboursée.`);
    }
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

  // Code promo utilisé (US-19, #101) : compté au paiement seulement (RM-10). Une commande remboursée
  // faute de stock (plus haut) ne le compte pas. Un dépassement du maximum (commande payée après son
  // annulation ou à la dernière seconde, utilisationsDepassees) est accepté et journalisé (revue #164).
  if (commande.codePromoId) {
    const code = await tx.codePromo.update({
      where: { id: commande.codePromoId },
      data: { utilisations: { increment: 1 } },
      select: { code: true, utilisations: true, utilisationsMax: true },
    });
    if (utilisationsDepassees(code)) {
      console.warn(
        `Webhook Stripe : code promo ${code.code} utilisé ${code.utilisations} fois pour un maximum de ${code.utilisationsMax} (commande n° ${commande.numero} payée après son annulation ou à la fin de sa réservation).`,
      );
    }
  }

  // Panier vidé : les produits sont achetés (le code promo a été copié dans la commande, RM-10)
  const panier = await tx.panier.findUnique({ where: { utilisateurId: commande.utilisateurId }, select: { id: true } });
  if (panier) {
    await tx.produitPanier.deleteMany({ where: { panierId: panier.id } });
    await tx.panier.update({ where: { id: panier.id }, data: { codePromoId: null } });
  }

  // Reçu au client et copie au bénévole livreur, après la validation de la transaction (ENF-07).
  // Chaque courriel envoyé est noté dans la commande; un échec reste visible dans /admin, d'où il
  // peut être renvoyé (#154) : un renvoi de cet événement par Stripe serait classé « déjà traité ».
  // Compte supprimé (US-28) avant l'envoi : courriel saisi dans Stripe Checkout (revue #152).
  const courrielSecours = session.customer_details?.email ?? null;
  apres(async () => {
    await envoyerCourrielsCommande(commande.id, { courrielSecours });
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
  // Délai de 15 s au lieu des 5 s par défaut de Prisma : certains gestionnaires appellent Stripe dans
  // la transaction (abonnement relu, remboursement RM-01). Un démarrage à froid de Neon ou une
  // réponse lente de Stripe annulerait sinon la transaction (P2028, revue #157).
  return traiterAvecIdempotence(evenement, gestionnaires, (travail) =>
    prisma.$transaction(travail, { timeout: 15_000, maxWait: 10_000 }),
  );
}
