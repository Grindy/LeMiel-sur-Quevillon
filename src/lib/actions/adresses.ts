"use server";

// Actions des adresses de livraison (US-25, #51). Chacune vérifie la session côté serveur et que
// l'adresse appartient à l'utilisateur connecté (RM-08) : une server action peut être appelée
// sans passer par la page. La validation et la normalisation viennent de src/lib/validation/adresse.ts (RM-03).
// Les commandes gardent leur copie de l'adresse (Commande.livraison*) : modifier ou supprimer une
// adresse ne change pas les commandes passées (RM-07).

import { revalidatePath } from "next/cache";
import { adresseApresSuppression, validerAdresse } from "@/lib/validation/adresse";
import { prisma } from "@/lib/prisma";
import { obtenirSession } from "@/lib/session";
import { identifiant } from "@/lib/validation/commun";
import { etatInvalide, type EtatAction } from "./etat";

const NON_CONNECTE: EtatAction = {
  ok: false,
  message: "Connectez-vous pour gérer vos adresses de livraison.",
};
// Même message si l'adresse n'existe pas ou si elle appartient à un autre client (RM-08)
const INTROUVABLE: EtatAction = { ok: false, message: "Cette adresse est introuvable." };
const ERREUR_ENREGISTREMENT: EtatAction = {
  ok: false,
  message: "L'adresse n'a pas pu être enregistrée. Veuillez réessayer.",
};

// Champs de ChampsAdresse qui affichent leur erreur (ErreurChamp, #174)
const CHAMPS_ADRESSE = ["prenom", "nom", "numeroCivique", "rue", "ville", "codePostal", "telephone"] as const;

function messagesErreurs(erreurs: Partial<Record<string, string[]>>): EtatAction {
  return etatInvalide(erreurs, CHAMPS_ADRESSE);
}

// Identifiant caché du formulaire, validé (#174) : une valeur inventée donne « introuvable »
function lireAdresseId(formData: FormData): string | null {
  const resultat = identifiant.safeParse(formData.get("adresseId"));
  return resultat.success ? resultat.data : null;
}

// « Mon compte » et le panier affichent les adresses à jour
function rafraichirPages() {
  revalidatePath("/compte");
  revalidatePath("/panier");
}

// Champs : prenom, nom (destinataire → Adresse.prenom/nom), numeroCivique, rue (→ ligne1), ville,
// codePostal, telephone (facultatif → Adresse.telephone, chaîne vide = null).
// La première adresse du client devient son adresse par défaut.
export async function ajouterAdresse(_etat: EtatAction, formData: FormData): Promise<EtatAction> {
  const session = await obtenirSession();
  if (!session) return NON_CONNECTE;
  const utilisateurId = session.utilisateur.id;

  const validation = validerAdresse(formData);
  if (!validation.succes) return messagesErreurs(validation.erreurs);

  try {
    await prisma.$transaction(async (tx) => {
      const nombre = await tx.adresse.count({ where: { utilisateurId } });
      await tx.adresse.create({
        data: { ...validation.adresse, utilisateurId, parDefaut: nombre === 0 },
      });
    });
  } catch (erreur) {
    console.error("Ajout de l'adresse impossible :", erreur);
    return ERREUR_ENREGISTREMENT;
  }

  rafraichirPages();
  return { ok: true, message: "L'adresse est enregistrée." };
}

// Mêmes champs + « adresseId »
export async function modifierAdresse(_etat: EtatAction, formData: FormData): Promise<EtatAction> {
  const session = await obtenirSession();
  if (!session) return NON_CONNECTE;

  const adresseId = lireAdresseId(formData);
  if (!adresseId) return INTROUVABLE;

  const validation = validerAdresse(formData);
  if (!validation.succes) return messagesErreurs(validation.erreurs);

  try {
    // Filtre sur l'utilisateur : l'adresse d'un autre client n'est jamais modifiée (RM-08)
    const { count } = await prisma.adresse.updateMany({
      where: { id: adresseId, utilisateurId: session.utilisateur.id },
      data: validation.adresse,
    });
    if (count === 0) return INTROUVABLE;
  } catch (erreur) {
    console.error("Modification de l'adresse impossible :", erreur);
    return ERREUR_ENREGISTREMENT;
  }

  rafraichirPages();
  return { ok: true, message: "L'adresse est modifiée." };
}

// Champ « adresseId ». Si c'était l'adresse par défaut, la plus récente des autres la remplace.
export async function supprimerAdresse(_etat: EtatAction, formData: FormData): Promise<EtatAction> {
  const session = await obtenirSession();
  if (!session) return NON_CONNECTE;
  const utilisateurId = session.utilisateur.id;

  const adresseId = lireAdresseId(formData);
  if (!adresseId) return INTROUVABLE;

  let supprimee: string | null;
  try {
    supprimee = await prisma.$transaction(async (tx) => {
      const adresse = await tx.adresse.findFirst({
        where: { id: adresseId, utilisateurId },
        select: { parDefaut: true, ligne1: true },
      });
      if (!adresse) return null;

      // Les commandes qui l'utilisaient gardent leur copie (adresseId → null, onDelete: SetNull)
      await tx.adresse.delete({ where: { id: adresseId } });

      if (adresse.parDefaut) {
        const restantes = await tx.adresse.findMany({
          where: { utilisateurId },
          select: { id: true, creeLe: true },
        });
        const nouvelleParDefaut = adresseApresSuppression(restantes);
        if (nouvelleParDefaut) {
          await tx.adresse.update({ where: { id: nouvelleParDefaut }, data: { parDefaut: true } });
        }
      }
      return adresse.ligne1;
    });
    if (supprimee === null) return INTROUVABLE;
  } catch (erreur) {
    console.error("Suppression de l'adresse impossible :", erreur);
    return { ok: false, message: "L'adresse n'a pas pu être supprimée. Veuillez réessayer." };
  }

  rafraichirPages();
  return { ok: true, message: `L'adresse ${supprimee} est supprimée.` };
}

// Champ « adresseId » : cette adresse devient la seule adresse par défaut du client
export async function definirAdresseParDefaut(_etat: EtatAction, formData: FormData): Promise<EtatAction> {
  const session = await obtenirSession();
  if (!session) return NON_CONNECTE;
  const utilisateurId = session.utilisateur.id;

  const adresseId = lireAdresseId(formData);
  if (!adresseId) return INTROUVABLE;

  let choisie: string | null;
  try {
    choisie = await prisma.$transaction(async (tx) => {
      const adresse = await tx.adresse.findFirst({ where: { id: adresseId, utilisateurId }, select: { ligne1: true } });
      if (!adresse) return null;
      await tx.adresse.updateMany({
        where: { utilisateurId, parDefaut: true, NOT: { id: adresseId } },
        data: { parDefaut: false },
      });
      await tx.adresse.update({ where: { id: adresseId }, data: { parDefaut: true } });
      return adresse.ligne1;
    });
    if (choisie === null) return INTROUVABLE;
  } catch (erreur) {
    console.error("Choix de l'adresse par défaut impossible :", erreur);
    return ERREUR_ENREGISTREMENT;
  }

  rafraichirPages();
  return { ok: true, message: `L'adresse ${choisie} est maintenant votre adresse par défaut.` };
}
