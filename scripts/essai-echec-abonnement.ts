// Scénario de vérification de US-13 (#85) : renouvellement refusé de l'abonnement « Amis du Rûcher »
// avec la carte 4000 0000 0000 0341 et une Test Clock de Stripe (horloge de test qu'on fait avancer).
// Usage (une étape à la fois, en regardant la console de « npm run dev » et /compte entre chaque) :
//   npm run stripe:essai-echec -- creer    courriel@exemple.com   horloge, client et abonnement payé (carte 4242)
//   npm run stripe:essai-echec -- refuser  courriel@exemple.com   carte 0341 par défaut, horloge au renouvellement
//   npm run stripe:essai-echec -- avancer  courriel@exemple.com 3 horloge avancée de 3 jours (relances de Stripe)
//   npm run stripe:essai-echec -- reparer  courriel@exemple.com   carte 4242 par défaut et facture en retard payée
//   npm run stripe:essai-echec -- etat     courriel@exemple.com   état chez Stripe et dans la BD
//   npm run stripe:essai-echec -- nettoyer courriel@exemple.com   horloge supprimée (client et abonnement aussi)
//
// Préalables : « npm run dev » et « npm run stripe:ecouter » ouverts (les webhooks font le travail du
// site), et un COMPTE DE TEST créé sur le site (ex. test+clerk_test@exemple.com, code 424242). Le
// compte ne doit avoir ni abonnement ouvert ni client Stripe (aucun achat ni abonnement) : le script
// le refuse, pour ne jamais remplacer un vrai abonnement ni perdre le lien vers un vrai client Stripe
// (revue #163). Le client Stripe de l'horloge est enregistré dans Utilisateur.stripeCustomerId, pour
// que « Gérer mon abonnement » ouvre son portail. Un essai déjà en cours doit être nettoyé avant
// d'en créer un autre (sinon son horloge ne pourrait plus être supprimée par « nettoyer »).
//
// Limite : graceJusquA est calculée avec l'heure réelle (graceAFixer), pas celle de l'horloge. Après
// « avancer », la grâce affichée par le site n'est donc pas finie; seuls les statuts de Stripe
// (relances, annulation) suivent l'horloge.
//
// Lancé avec la condition « react-server » pour pouvoir importer les modules « server-only ».

import "dotenv/config";
import type Stripe from "stripe";
import { prisma } from "../src/lib/prisma";
import { obtenirPlanAmis } from "../src/lib/services/plans";
import { stripe } from "../src/lib/stripe";

const JOUR_S = 24 * 60 * 60;
const STATUTS_OUVERTS = ["ACTIF", "EN_RETARD", "IMPAYE"] as const;
const USAGE =
  "Usage : npm run stripe:essai-echec -- <creer|refuser|avancer|reparer|etat|nettoyer> courriel@exemple.com [jours]";

type Contexte = { utilisateur: { id: string; prenom: string; courriel: string; stripeCustomerId: string | null } };

async function trouverUtilisateur(courriel: string): Promise<Contexte["utilisateur"]> {
  const utilisateur = await prisma.utilisateur.findFirst({
    where: { courriel: { equals: courriel, mode: "insensitive" } },
    select: { id: true, prenom: true, courriel: true, stripeCustomerId: true },
  });
  if (!utilisateur) throw new Error(`Aucun compte avec le courriel ${courriel}. Inscrivez-vous d'abord sur le site.`);
  return utilisateur;
}

// Client Stripe de l'horloge créé par « creer » : son métadonnée essai85 le distingue d'un vrai client
async function clientDeLEssai(utilisateur: Contexte["utilisateur"]): Promise<Stripe.Customer & { test_clock: string }> {
  if (!utilisateur.stripeCustomerId) throw new Error("Ce compte n'a pas de client Stripe : lancez d'abord « creer ».");
  const client = await stripe().customers.retrieve(utilisateur.stripeCustomerId);
  if (client.deleted || client.metadata.essai85 !== "oui" || !client.test_clock) {
    throw new Error("Le client Stripe de ce compte n'a pas été créé par ce script : rien n'est modifié.");
  }
  const horloge = typeof client.test_clock === "string" ? client.test_clock : client.test_clock.id;
  return { ...client, test_clock: horloge };
}

// Client Stripe déjà enregistré dans le compte, avant « creer » (revue #163) :
// - client d'essai encore là → refus : « nettoyer » d'abord, sinon son horloge serait perdue;
// - vrai client (achats, ancien abonnement) → refus : le remplacer couperait le lien avec ses
//   factures et créerait un 2e client au prochain abonnement;
// - absent, supprimé ou introuvable (autre compte Stripe, autre mode) → rien à protéger.
async function verifierAucunClient(utilisateur: Contexte["utilisateur"]) {
  if (!utilisateur.stripeCustomerId) return;
  let client: Stripe.Customer | Stripe.DeletedCustomer;
  try {
    client = await stripe().customers.retrieve(utilisateur.stripeCustomerId);
  } catch (erreur) {
    if ((erreur as { code?: string }).code === "resource_missing") return;
    throw erreur;
  }
  if (client.deleted) return;
  if (client.metadata.essai85 === "oui") {
    throw new Error("Un essai est déjà en cours pour ce compte : lancez « nettoyer » avant de recommencer.");
  }
  throw new Error(
    `Ce compte a déjà un client Stripe (${client.id}) : utilisez un compte de test qui n'a jamais rien acheté ni d'abonnement.`,
  );
}

async function abonnementDeLEssai(clientId: string): Promise<Stripe.Subscription> {
  const { data } = await stripe().subscriptions.list({ customer: clientId, status: "all", limit: 1 });
  if (!data[0]) throw new Error("Aucun abonnement pour ce client.");
  return data[0];
}

// L'horloge traite les événements en arrière-plan : on attend qu'elle soit prête
async function attendreHorloge(horlogeId: string) {
  for (let essai = 0; essai < 60; essai++) {
    const horloge = await stripe().testHelpers.testClocks.retrieve(horlogeId);
    if (horloge.status === "ready") return horloge;
    if (horloge.status === "internal_failure") throw new Error("L'horloge de test de Stripe a échoué.");
    await new Promise((r) => setTimeout(r, 2000));
  }
  throw new Error("L'horloge n'est pas prête après 2 minutes : relancez « etat » plus tard.");
}

async function avancerHorloge(horlogeId: string, cible: number) {
  await stripe().testHelpers.testClocks.advance(horlogeId, { frozen_time: cible });
  const horloge = await attendreHorloge(horlogeId);
  console.log(`Horloge au ${new Date(horloge.frozen_time * 1000).toLocaleString("fr-CA")}.`);
}

// Carte de test par défaut du client et de l'abonnement (pm_card_visa = 4242, pm_card_chargeCustomerFail = 0341)
async function changerCarte(clientId: string, abonnementId: string, jeton: "pm_card_visa" | "pm_card_chargeCustomerFail") {
  const carte = await stripe().paymentMethods.attach(jeton, { customer: clientId });
  await stripe().customers.update(clientId, { invoice_settings: { default_payment_method: carte.id } });
  await stripe().subscriptions.update(abonnementId, { default_payment_method: carte.id });
  return carte;
}

async function creer(utilisateur: Contexte["utilisateur"]) {
  const plan = await obtenirPlanAmis();
  if (!plan) throw new Error("Aucun plan d'abonnement actif dans la base : lancez « npx prisma migrate deploy ».");
  const abonnement = await prisma.abonnement.findUnique({ where: { utilisateurId: utilisateur.id } });
  if (abonnement && (STATUTS_OUVERTS as readonly string[]).includes(abonnement.statut)) {
    throw new Error(`Ce compte a déjà un abonnement ${abonnement.statut} : utilisez un compte de test sans abonnement.`);
  }
  await verifierAucunClient(utilisateur);

  const maintenant = Math.floor(Date.now() / 1000);
  const horloge = await stripe().testHelpers.testClocks.create({
    frozen_time: maintenant,
    name: `LMSQ #85 ${utilisateur.courriel}`,
  });
  const client = await stripe().customers.create({
    email: utilisateur.courriel,
    name: utilisateur.prenom,
    test_clock: horloge.id,
    metadata: { utilisateurId: utilisateur.id, essai85: "oui" },
  });
  // Comme « Je m'abonne! » : le client Stripe est celui du compte (portail de « Gérer mon abonnement »).
  // Enregistré tout de suite : si une étape suivante échoue, « nettoyer » retrouve l'horloge.
  await prisma.utilisateur.update({ where: { id: utilisateur.id }, data: { stripeCustomerId: client.id } });
  const carte = await stripe().paymentMethods.attach("pm_card_visa", { customer: client.id });
  await stripe().customers.update(client.id, { invoice_settings: { default_payment_method: carte.id } });

  // Prix du plan de la base, comme « Je m'abonne! » (#183). Hors de Checkout, price_data exige un
  // produit existant (pas de product_data).
  const produit = await stripe().products.create({ name: plan.nom, metadata: { essai85: "oui" } });
  const nouvel = await stripe().subscriptions.create({
    customer: client.id,
    items: [
      {
        price_data: {
          currency: "cad",
          unit_amount: plan.prixEnCents,
          recurring: { interval: "month" },
          tax_behavior: "exclusive",
          product: produit.id,
        },
      },
    ],
    default_payment_method: carte.id,
    metadata: { utilisateurId: utilisateur.id }, // comme #78 : le webhook retrouve l'utilisateur
  });
  console.log(`Horloge ${horloge.id}, client ${client.id}, abonnement ${nouvel.id} (${nouvel.status}).`);
  console.log("Attendu : invoice.paid → ligne Abonnement ACTIF et reçu de bienvenue dans la console du site.");
  console.log("Ensuite : npm run stripe:essai-echec -- refuser " + utilisateur.courriel);
}

async function refuser(utilisateur: Contexte["utilisateur"]) {
  const client = await clientDeLEssai(utilisateur);
  const abonnement = await abonnementDeLEssai(client.id);
  await changerCarte(client.id, abonnement.id, "pm_card_chargeCustomerFail");
  console.log("Carte 4000 0000 0000 0341 par défaut (enregistrée, mais chaque paiement est refusé).");

  // Renouvellement : fin de la période + 2 h (Stripe tente le paiement environ 1 h après la facture)
  const fin = Math.max(...abonnement.items.data.map((e) => e.current_period_end));
  await avancerHorloge(client.test_clock, fin + 2 * 60 * 60);
  console.log("Attendu : invoice.payment_failed → EN_RETARD, graceJusquA remplie et UN avis « Paiement refusé ».");
  console.log("Ensuite : avancer de 1 ou 2 jours (relances, pas de 2e avis), puis « reparer » ou avancer de 8 jours.");
}

async function avancer(utilisateur: Contexte["utilisateur"], jours: number) {
  if (!Number.isInteger(jours) || jours < 1 || jours > 30) throw new Error("Nombre de jours : entier de 1 à 30.");
  const client = await clientDeLEssai(utilisateur);
  const horloge = await stripe().testHelpers.testClocks.retrieve(client.test_clock);
  await avancerHorloge(client.test_clock, horloge.frozen_time + jours * JOUR_S);
  await etat(utilisateur);
}

async function reparer(utilisateur: Contexte["utilisateur"]) {
  const client = await clientDeLEssai(utilisateur);
  const abonnement = await abonnementDeLEssai(client.id);
  await changerCarte(client.id, abonnement.id, "pm_card_visa");
  console.log("Carte 4242 par défaut.");
  // La facture en retard est payée tout de suite (sinon à la prochaine relance de Stripe)
  const { data } = await stripe().invoices.list({ subscription: abonnement.id, status: "open", limit: 5 });
  for (const facture of data) {
    if (!facture.id) continue;
    const payee = await stripe().invoices.pay(facture.id);
    console.log(`Facture ${payee.number ?? payee.id} : ${payee.status}.`);
  }
  console.log("Attendu : invoice.paid → ACTIF, graceJusquA vide et reçu de renouvellement.");
}

async function etat(utilisateur: Contexte["utilisateur"]) {
  const client = await clientDeLEssai(utilisateur);
  const horloge = await stripe().testHelpers.testClocks.retrieve(client.test_clock);
  const abonnement = await abonnementDeLEssai(client.id);
  const ligne = await prisma.abonnement.findUnique({ where: { utilisateurId: utilisateur.id } });
  console.log(`Horloge : ${new Date(horloge.frozen_time * 1000).toLocaleString("fr-CA")} (${horloge.status})`);
  console.log(`Stripe  : abonnement ${abonnement.id} ${abonnement.status}`);
  console.log(
    ligne
      ? `BD      : ${ligne.statut}, graceJusquA ${ligne.graceJusquA?.toLocaleString("fr-CA") ?? "vide"}, fin de période ${ligne.finPeriodeCourante.toLocaleString("fr-CA")}`
      : "BD      : aucune ligne Abonnement (webhook pas encore reçu? « npm run stripe:ecouter » est-il ouvert?)",
  );
}

async function nettoyer(utilisateur: Contexte["utilisateur"]) {
  const client = await clientDeLEssai(utilisateur);
  // Abonnements de l'essai, lus AVANT de supprimer l'horloge (ils disparaissent avec elle)
  const { data } = await stripe().subscriptions.list({ customer: client.id, status: "all", limit: 20 });
  // Supprimer l'horloge supprime aussi son client et son abonnement
  await stripe().testHelpers.testClocks.del(client.test_clock);
  await prisma.utilisateur.update({ where: { id: utilisateur.id }, data: { stripeCustomerId: null } });
  // La ligne de l'essai passe à ANNULE ici, sans attendre customer.subscription.deleted (revue #163) :
  // le webhook peut ne jamais arriver (stripe:ecouter fermé, objets supprimés avec l'horloge). Seule la
  // ligne d'un abonnement de l'essai est touchée.
  const { count } = await prisma.abonnement.updateMany({
    where: { utilisateurId: utilisateur.id, stripeSubscriptionId: { in: data.map((a) => a.id) } },
    data: { statut: "ANNULE", annuleFinPeriode: false, graceJusquA: null },
  });
  // Paiements de l'essai retirés des ventes du seuil de taxes (RM-17, #111) : ils sont datés à l'heure
  // de l'horloge (souvent l'année suivante) et fausseraient le seuil de la BD de développement. Seuls
  // les paiements des abonnements de l'essai sont supprimés.
  const paiements = await prisma.paiementAbonnement.deleteMany({
    where: { stripeSubscriptionId: { in: data.map((a) => a.id) } },
  });
  console.log(`Horloge ${client.test_clock} supprimée, avec son client et son abonnement.`);
  console.log(count > 0 ? "Ligne Abonnement de l'essai passée à ANNULE." : "Aucune ligne Abonnement de l'essai dans la BD.");
  console.log(`Paiements d'abonnement de l'essai retirés des ventes : ${paiements.count}.`);
}

async function main() {
  const [etape, courriel, jours] = process.argv.slice(2);
  if (!etape || !courriel) {
    console.error(USAGE);
    process.exitCode = 1;
    return;
  }
  const utilisateur = await trouverUtilisateur(courriel.trim());

  switch (etape) {
    case "creer":
      return creer(utilisateur);
    case "refuser":
      return refuser(utilisateur);
    case "avancer":
      return avancer(utilisateur, Number(jours ?? 1));
    case "reparer":
      return reparer(utilisateur);
    case "etat":
      return etat(utilisateur);
    case "nettoyer":
      return nettoyer(utilisateur);
    default:
      console.error(USAGE);
      process.exitCode = 1;
  }
}

main()
  .catch((erreur) => {
    console.error(erreur instanceof Error ? erreur.message : erreur);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
