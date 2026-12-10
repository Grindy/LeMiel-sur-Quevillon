import "server-only";

// Courriels envoyés après le paiement d'une commande (#154) : reçu au client (US-04, #72) et copie au
// bénévole livreur (US-07, #73). Appelé par le webhook (ctx.apres, après la réponse à Stripe) et par
// « Renvoyer » dans /admin. Chaque courriel est noté dans la commande (recuEnvoyeLe,
// livraisonEnvoyeeLe) seulement s'il est parti : un échec reste visible dans /admin et peut être
// repris. Les clés d'idempotence de Resend (24 h, avec une empreinte du contenu : voir
// src/lib/cle-idempotence.ts) empêchent un doublon si deux envois identiques se croisent.

import { courrielLivraison, envoyerCourriel } from "@/lib/courriel";
import { genererRecu } from "@/lib/courriels/recu";
import { prisma } from "@/lib/prisma";
import { stripe } from "@/lib/stripe";
import { payeeAvantReprise, type EtatCourriel, type ResultatCourriels } from "@/lib/reprise-courriels";

// Envoie les courriels pas encore envoyés d'une commande PAYEE. courrielSecours : courriel saisi dans
// Stripe Checkout, utilisé si le compte a été supprimé (US-28) avant l'envoi. Absent (« Renvoyer »
// dans /admin), il est relu chez Stripe avec la session de la commande (revue #158) : sinon la copie
// au livreur n'aurait aucun moyen de joindre le client. Ne lance pas d'erreur :
// chaque échec est journalisé et renvoyé dans le résultat. null si la commande n'est pas PAYEE.
export async function envoyerCourrielsCommande(
  commandeId: string,
  { courrielSecours }: { courrielSecours?: string | null } = {},
): Promise<ResultatCourriels | null> {
  const commande = await prisma.commande.findUnique({
    where: { id: commandeId },
    include: {
      lignes: { orderBy: { nomProduit: "asc" } },
      codePromo: { select: { code: true } },
      utilisateur: { select: { prenom: true, courriel: true, anonymiseLe: true } },
    },
  });
  if (!commande || commande.statut !== "PAYEE") return null;

  // Compte supprimé : le courriel de la fiche est la valeur neutre (revue #152)
  const courrielClient = commande.utilisateur.anonymiseLe
    ? (courrielSecours ?? (await courrielCheckout(commande.stripeCheckoutSessionId)))
    : commande.utilisateur.courriel;
  const client = { prenom: commande.utilisateur.prenom, courriel: courrielClient ?? "inconnu" };
  const codePromo = commande.codePromo?.code;

  // En parallèle : l'échec de l'un n'empêche pas l'autre
  const [recu, livraison] = await Promise.all([
    commande.recuEnvoyeLe
      ? ("deja" as const)
      : !courrielClient
        ? ("sans-courriel" as const)
        : tenter(`reçu de la commande ${commande.numero}`, async () => {
            const recu = genererRecu(commande, client, { codePromo });
            await envoyerCourriel({ a: courrielClient, ...recu, cleIdempotence: `recu-${commande.id}` });
            await prisma.commande.update({ where: { id: commande.id }, data: { recuEnvoyeLe: new Date() } });
          }),
    commande.livraisonEnvoyeeLe
      ? ("deja" as const)
      : tenter(`copie au livreur de la commande ${commande.numero}`, async () => {
          const copie = genererRecu(commande, client, { codePromo, pourLivreur: true });
          await envoyerCourriel({
            a: courrielLivraison(),
            ...copie,
            repondreA: courrielClient ?? undefined, // le bénévole peut répondre directement au client
            cleIdempotence: `livraison-${commande.id}`,
          });
          await prisma.commande.update({ where: { id: commande.id }, data: { livraisonEnvoyeeLe: new Date() } });
        }),
  ]);
  return { recu, livraison };
}

// Courriel saisi par le client dans Stripe Checkout, ou null (session absente, illisible ou d'un
// autre compte Stripe). Ne lance pas d'erreur : le renvoi continue sans ce courriel.
async function courrielCheckout(sessionId: string | null): Promise<string | null> {
  if (!sessionId) return null;
  try {
    const session = await stripe().checkout.sessions.retrieve(sessionId);
    return session.customer_details?.email ?? null;
  } catch (erreur) {
    console.error(`Courriel de la session Stripe ${sessionId} illisible :`, erreur);
    return null;
  }
}

async function tenter(description: string, envoi: () => Promise<void>): Promise<EtatCourriel> {
  try {
    await envoi();
    return "envoye";
  } catch (erreur) {
    console.error(`Envoi du courriel impossible (${description}) :`, erreur);
    return "echec";
  }
}

// Commandes PAYEE dont un courriel n'est pas parti, payées depuis plus de DELAI_AVANT_REPRISE_MS
// (« Courriels non envoyés » de /admin). Le reçu d'un compte supprimé n'est pas signalé : il ne peut
// plus être envoyé.
export async function listerCourrielsNonEnvoyes(maintenant: Date = new Date()) {
  return prisma.commande.findMany({
    where: {
      statut: "PAYEE",
      payeeLe: { lt: payeeAvantReprise(maintenant) },
      OR: [{ livraisonEnvoyeeLe: null }, { recuEnvoyeLe: null, utilisateur: { anonymiseLe: null } }],
    },
    select: {
      id: true,
      numero: true,
      payeeLe: true,
      livraisonNom: true,
      recuEnvoyeLe: true,
      livraisonEnvoyeeLe: true,
      utilisateur: { select: { anonymiseLe: true } },
    },
    orderBy: { payeeLe: "asc" },
  });
}

export type CommandeCourrielsNonEnvoyes = Awaited<ReturnType<typeof listerCourrielsNonEnvoyes>>[number];
