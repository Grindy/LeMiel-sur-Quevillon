"use server";

// Actions des informations personnelles de « Mon compte » (US-26, #92). Chacune vérifie la session
// côté serveur : une server action peut être appelée sans passer par la page.
// Les commandes gardent leur copie du nom et du téléphone (Commande.livraison*) : modifier ces
// informations ne change pas les commandes passées (RM-07).

import { clerkClient, currentUser } from "@clerk/nextjs/server";
import { Prisma } from "@prisma/client";
import { revalidatePath } from "next/cache";
import { validerInfosPersonnelles } from "@/lib/infos-personnelles";
import { prisma } from "@/lib/prisma";
import { courrielPrincipal } from "@/lib/services/utilisateurs";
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

  revalidatePath("/compte");
  return { ok: true, message: "Votre courriel est modifié." };
}
