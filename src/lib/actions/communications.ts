"use server";

// Communications aux Amis du Rûcher (US-18, #98).
// - envoyerCommunication : formulaire de /admin. Bouton « M'envoyer un essai » (mode=essai) : le
//   courriel part seulement à l'administrateur connecté. Bouton « Confirmer l'envoi » (mode=envoi,
//   après la confirmation du formulaire) : un courriel à chaque Ami du Rûcher valide qui accepte
//   les communications (envoi groupé de Resend). Un même contenu n'est envoyé qu'une fois à chaque
//   Ami (#168, table EnvoiCommunication).
// - modifierPreferenceCommunications : case « Recevoir les communications » de /compte (Loi
//   canadienne anti-pourriel : se désabonner sans annuler son abonnement).

import { revalidatePath } from "next/cache";
import {
  MESSAGE_AUCUN_DESTINATAIRE,
  MESSAGE_CODE_INDISPONIBLE,
  MESSAGE_CONFIRMATION_REQUISE,
  MESSAGE_DEJA_ENVOYEE,
  destinatairesRestants,
  estCodeProposable,
  messageEnvoi,
} from "@/lib/communication";
import { empreinteCommunication } from "@/lib/cle-idempotence";
import { envoyerCourriel, envoyerCourrielsGroupes, type Courriel } from "@/lib/courriel";
import { genererCommunication, type CodeAnnonce, type ContenuCommunication } from "@/lib/courriels/communication";
import { origineDuSite } from "@/lib/origine";
import { prisma } from "@/lib/prisma";
import { destinatairesDejaServis, listerDestinataires, noterEnvois } from "@/lib/services/communications";
import { exigerAdministrateur, obtenirSession } from "@/lib/session";
import { caseACocher } from "@/lib/validation/commun";
import { schemaModeCommunication, validerCommunication } from "@/lib/validation/communication";
import { etatInvalide, type EtatAction } from "./etat";

export async function envoyerCommunication(_etat: EtatAction, formData: FormData): Promise<EtatAction> {
  const session = await exigerAdministrateur();
  const saisieMode = schemaModeCommunication.safeParse(formData.get("mode"));
  if (!saisieMode.success) return { ok: false, message: saisieMode.error.issues[0].message };
  const mode = saisieMode.data;
  if (mode === "envoi" && formData.get("confirmation") !== "oui") {
    return { ok: false, message: MESSAGE_CONFIRMATION_REQUISE };
  }

  const validation = validerCommunication({
    sujet: formData.get("sujet"),
    message: formData.get("message"),
    codePromoId: formData.get("codePromoId"),
  });
  if (!validation.ok) return etatInvalide(validation.erreurs, ["sujet", "message", "codePromoId"]);
  const { sujet, message, codePromoId } = validation.donnees;

  try {
    const maintenant = new Date();
    let code: CodeAnnonce | null = null;
    if (codePromoId) {
      // Relu au moment de l'envoi : il a pu expirer, être épuisé ou désactivé depuis l'affichage
      const trouve = await prisma.codePromo.findUnique({ where: { id: codePromoId } });
      if (!trouve || !estCodeProposable(trouve, maintenant)) return { ok: false, message: MESSAGE_CODE_INDISPONIBLE };
      code = { code: trouve.code, pourcentage: trouve.pourcentage, expireLe: trouve.expireLe };
    }

    const contenu: ContenuCommunication = { sujet, message, code };
    const urlPreferences = `${await origineDuSite()}/compte#communications`;
    const courrielPour = (destinataire: { prenom: string; courriel: string }): Courriel => {
      const { html, texte } = genererCommunication(contenu, destinataire, urlPreferences);
      return { a: destinataire.courriel, sujet, html, texte };
    };

    if (mode === "essai") {
      const { prenom, courriel } = session.utilisateur;
      await envoyerCourriel({ ...courrielPour({ prenom, courriel }), sujet: `[Essai] ${sujet}` });
      return { ok: true, message: `Essai envoyé à ${courriel}. Le formulaire est gardé pour l'envoi aux Amis.` };
    }

    const destinataires = await listerDestinataires(maintenant);
    if (destinataires.length === 0) return { ok: false, message: MESSAGE_AUCUN_DESTINATAIRE };

    // Un même contenu n'est envoyé qu'une fois à chaque Ami (#168) : ceux qui l'ont déjà reçu (envoi
    // précédent, ou essai interrompu par une erreur) sont retirés, quelle que soit leur place dans la
    // liste. Pour un rappel, l'administrateur change le sujet.
    const empreinte = empreinteCommunication(validation.donnees);
    const restants = destinatairesRestants(destinataires, await destinatairesDejaServis(empreinte));
    if (restants.length === 0) return { ok: false, message: MESSAGE_DEJA_ENVOYEE };

    const { envoyes, refuses } = await envoyerCourrielsGroupes(
      restants.map(courrielPour),
      "communication-amis",
      // Après chaque paquet, avant le suivant : une erreur plus loin ne fera pas renvoyer celui-ci
      (positions) => noterEnvois(empreinte, positions.map((position) => restants[position].id)),
    );
    // Réussite si au moins un Ami l'a reçue; les adresses refusées sont détaillées dans le message
    return { ok: envoyes > 0, message: messageEnvoi(envoyes, refuses, destinataires.length - restants.length) };
  } catch (erreur) {
    console.error("Envoi d'une communication aux Amis du Rûcher impossible :", erreur);
    // Raison donnée par Resend (ex. domaine non vérifié : seule l'adresse du propriétaire du compte
    // Resend peut recevoir des courriels), utile à l'administrateur
    const detail = erreur instanceof Error && erreur.message.startsWith("Échec de l'envoi") ? ` ${erreur.message}` : "";
    return {
      ok: false,
      message:
        mode === "essai"
          ? `L'essai n'a pas pu être envoyé.${detail}`
          : `La communication n'a pas pu être envoyée.${detail} Après correction, renvoyez le même contenu : les Amis qui l'ont déjà reçue ne la recevront pas une 2e fois.`,
    };
  }
}

export async function modifierPreferenceCommunications(_etat: EtatAction, formData: FormData): Promise<EtatAction> {
  const session = await obtenirSession();
  if (!session) return { ok: false, message: "Connectez-vous pour modifier vos préférences." };
  const saisie = caseACocher.safeParse(formData.get("recoitCommunications") ?? undefined);
  if (!saisie.success) return { ok: false, message: "Choix invalide." };
  const recoit = saisie.data;

  try {
    await prisma.utilisateur.update({
      where: { id: session.utilisateur.id },
      data: { recoitCommunications: recoit },
    });
  } catch (erreur) {
    console.error("Préférence de communications non enregistrée :", erreur);
    return { ok: false, message: "Votre préférence n'a pas pu être enregistrée. Veuillez réessayer." };
  }

  revalidatePath("/compte");
  return {
    ok: true,
    message: recoit
      ? "Vous recevrez les communications et les offres des Amis du Rûcher."
      : "Vous ne recevrez plus les communications des Amis du Rûcher. Votre abonnement n'est pas modifié.",
  };
}
