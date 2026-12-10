"use server";

// Actions des informations personnelles de « Mon compte » (US-26, #92). Chacune vérifie la session
// côté serveur : une server action peut être appelée sans passer par la page.
// Les commandes gardent leur copie du nom et du téléphone (Commande.livraison*) : modifier ces
// informations ne change pas les commandes passées (RM-07).

import { clerkClient, currentUser } from "@clerk/nextjs/server";
import { Prisma } from "@prisma/client";
import { revalidatePath } from "next/cache";
import { abonnementEncoreFacture } from "@/lib/abonnement";
import { refusAbonnement } from "@/lib/abonnement-checkout";
import { validerInfosPersonnelles } from "@/lib/infos-personnelles";
import { prisma } from "@/lib/prisma";
import { clientStripeExistant, mettreAJourClientStripe } from "@/lib/services/client-stripe";
import { anonymiserUtilisateur, courrielPrincipal } from "@/lib/services/utilisateurs";
import { stripe } from "@/lib/stripe";
import { obtenirSession } from "@/lib/session";
import type { EtatAction } from "./etat";

const NON_CONNECTE: EtatAction = {
  ok: false,
  message: "Connectez-vous pour modifier vos informations.",
};
const ERREUR_ENREGISTREMENT: EtatAction = {
  ok: false,
  message: "Vos informations n'ont pas pu être enregistrées. Veuillez réessayer.",
};

// Champs : prenom, nom, telephone (facultatif, chaîne vide = null).
export async function modifierInfosPersonnelles(_etat: EtatAction, formData: FormData): Promise<EtatAction> {
  const session = await obtenirSession();
  if (!session) return NON_CONNECTE;
  const { utilisateur } = session;

  const validation = validerInfosPersonnelles(formData);
  if (!validation.succes) {
    return { ok: false, message: Object.values(validation.erreurs).flat().join(" ") };
  }
  const { prenom, nom, telephone } = validation.infos;

  try {
    // Clerk d'abord : le webhook user.updated recopie le prénom et le nom de Clerk dans la BD; sans
    // cette mise à jour, il remettrait les anciens. Le téléphone n'est gardé que chez nous.
    if (utilisateur.clerkId) {
      const clerk = await clerkClient();
      await clerk.users.updateUser(utilisateur.clerkId, { firstName: prenom, lastName: nom });
    }
    await prisma.utilisateur.update({
      where: { id: utilisateur.id },
      data: { prenom, nom, telephone },
    });
  } catch (erreur) {
    console.error("Modification des informations personnelles impossible :", erreur);
    return ERREUR_ENREGISTREMENT;
  }
  // Nom du client Stripe (page de paiement, reçus de Stripe), revue #153
  await mettreAJourClientStripe(utilisateur.stripeCustomerId, { prenom, nom });

  revalidatePath("/compte");
  return { ok: true, message: "Vos informations sont enregistrées." };
}

// Après la vérification du nouveau courriel chez Clerk (ModifierCourriel) : recopie le courriel
// principal du compte Clerk dans Utilisateur.courriel. Le courriel est lu chez Clerk, jamais reçu du
// navigateur : seul un courriel vérifié par Clerk peut être enregistré. Le webhook user.updated fait
// la même chose; cette action rend le changement visible tout de suite (et fonctionne sans webhook).
export async function synchroniserCourriel(): Promise<EtatAction> {
  const session = await obtenirSession();
  if (!session) return NON_CONNECTE;

  const compte = await currentUser();
  const courriel = compte && courrielPrincipal(compte.emailAddresses, compte.primaryEmailAddressId);
  if (!courriel) return ERREUR_ENREGISTREMENT;

  try {
    await prisma.utilisateur.update({ where: { id: session.utilisateur.id }, data: { courriel } });
  } catch (erreur) {
    // Courriel unique : une autre fiche (ex. créée par le seed, sans compte Clerk) l'utilise déjà
    if (erreur instanceof Prisma.PrismaClientKnownRequestError && erreur.code === "P2002") {
      return { ok: false, message: "Ce courriel est déjà associé à un autre compte." };
    }
    console.error("Synchronisation du courriel impossible :", erreur);
    return ERREUR_ENREGISTREMENT;
  }
  // Courriel du client Stripe (page de paiement, reçus de Stripe), revue #153
  await mettreAJourClientStripe(session.utilisateur.stripeCustomerId, { courriel });

  revalidatePath("/compte");
  return { ok: true, message: "Votre courriel est modifié." };
}

// « Supprimer mes données » (US-28, #95) : anonymise la fiche et supprime le compte Clerk, après la
// confirmation demandée dans SupprimerCompte (#97). Le navigateur déconnecte ensuite la personne.
// Ordre : Clerk d'abord. Si Clerk refuse, rien n'a changé et la personne peut réessayer. Si la BD
// échoue après, le webhook user.deleted de Clerk refait l'anonymisation. (Dans l'ordre inverse, un
// échec chez Clerk laisserait un compte Clerk actif; utilisateurCourant() lui recréerait une fiche.)
export async function supprimerMesDonnees(): Promise<EtatAction> {
  const session = await obtenirSession();
  if (!session) return { ok: false, message: "Connectez-vous pour supprimer vos données." };
  const { utilisateur } = session;

  // En attendant l'annulation automatique chez Stripe (#96) : sans elle, l'abonnement continuerait
  // d'être facturé après la suppression du compte.
  // Vérifié aussi chez Stripe (revue #153) : tant que le webhook de #79 n'enregistre pas l'abonnement
  // en BD, seul Stripe sait qu'il est actif. Si Stripe ne répond pas, on refuse par prudence.
  const ABONNEMENT_ACTIF: EtatAction = {
    ok: false,
    message:
      "Votre abonnement aux Amis du Rûcher est encore actif. Annulez-le d'abord avec « Gérer mon abonnement », puis revenez supprimer vos données.",
  };
  const abonnement = await prisma.abonnement.findUnique({ where: { utilisateurId: utilisateur.id } });
  if (abonnementEncoreFacture(abonnement)) return ABONNEMENT_ACTIF;
  try {
    const clientStripeId = await clientStripeExistant(utilisateur);
    if (clientStripeId) {
      const abonnements = await stripe().subscriptions.list({ customer: clientStripeId, status: "all", limit: 20 });
      if (refusAbonnement({ abonnement: null, statutsStripe: abonnements.data.map((a) => a.status) })) {
        return ABONNEMENT_ACTIF;
      }
    }
  } catch (erreur) {
    console.error("Vérification de l'abonnement chez Stripe impossible :", erreur);
    return { ok: false, message: "Vos données n'ont pas pu être supprimées. Veuillez réessayer." };
  }

  try {
    if (utilisateur.clerkId) {
      const clerk = await clerkClient();
      try {
        await clerk.users.deleteUser(utilisateur.clerkId);
      } catch (erreur) {
        // Déjà supprimé chez Clerk (ex. double clic) : on continue avec la BD
        if ((erreur as { status?: number }).status !== 404) throw erreur;
      }
    }
    // false : fiche absente (utilisateur du mode démo) ou déjà anonymisée par le webhook
    const anonymise = await anonymiserUtilisateur({ id: utilisateur.id });
    if (!anonymise && !utilisateur.clerkId) {
      return { ok: false, message: "Ce compte n'existe pas dans la base de données (mode démo)." };
    }
  } catch (erreur) {
    console.error("Suppression des données impossible :", erreur);
    return { ok: false, message: "Vos données n'ont pas pu être supprimées. Veuillez réessayer." };
  }

  return { ok: true, message: "Vos données personnelles sont supprimées. Au revoir!" };
}
