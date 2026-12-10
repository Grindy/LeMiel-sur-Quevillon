// Communications aux Amis du Rûcher (US-18, #98) : validation du formulaire de l'administration,
// choix des destinataires et découpage des envois.
// Module PUR (pas de « server-only », pas d'accès à la BD) : testé par Vitest.
//
// RM-06 : seuls les Amis du Rûcher valides reçoivent les communications (abonnement actif, même
// annulé pour la fin de la période payée, RM-09, ou en retard mais encore dans sa grâce, RM-05).
// Loi canadienne anti-pourriel : un Ami peut refuser les communications dans « Mon compte »
// (Utilisateur.recoitCommunications) sans annuler son abonnement; chaque courriel y mène.

import type { Abonnement, CodePromo, Utilisateur } from "@prisma/client";
import { estAmiDuRucher } from "./abonnement";

export const SUJET_MAX = 150;
export const MESSAGE_MAX = 5000;

// Resend accepte au plus 100 courriels par appel de son API d'envoi groupé (batch)
export const TAILLE_PAQUET = 100;

export const MESSAGE_AUCUN_DESTINATAIRE = "Aucun Ami du Rûcher ne peut recevoir cette communication pour le moment.";
export const MESSAGE_CONFIRMATION_REQUISE = "Confirmez l'envoi à la liste des Amis du Rûcher.";
export const MESSAGE_CODE_INDISPONIBLE =
  "Ce code promo ne peut plus être proposé (expiré, épuisé, désactivé ou ouvert à tous) : choisissez-en un autre.";

export type DonneesCommunication = { sujet: string; message: string; codePromoId: string | null };

export type ResultatValidationCommunication =
  | { ok: true; donnees: DonneesCommunication }
  | { ok: false; message: string };

// Sujet et message obligatoires; retours de ligne normalisés (\r\n du navigateur → \n)
export function validerCommunication(champs: {
  sujet: unknown;
  message: unknown;
  codePromoId: unknown;
}): ResultatValidationCommunication {
  const sujet = typeof champs.sujet === "string" ? champs.sujet.replace(/\s+/g, " ").trim() : "";
  const message = typeof champs.message === "string" ? champs.message.replace(/\r\n?/g, "\n").trim() : "";

  if (!sujet) return { ok: false, message: "Le sujet est obligatoire." };
  if (sujet.length > SUJET_MAX) return { ok: false, message: `Le sujet doit contenir au plus ${SUJET_MAX} caractères.` };
  if (!message) return { ok: false, message: "Le message est obligatoire." };
  if (message.length > MESSAGE_MAX) {
    return { ok: false, message: `Le message doit contenir au plus ${MESSAGE_MAX} caractères.` };
  }

  const codePromoId =
    typeof champs.codePromoId === "string" && champs.codePromoId.trim() !== "" ? champs.codePromoId.trim() : null;
  return { ok: true, donnees: { sujet, message, codePromoId } };
}

// Paragraphes du message : séparés par une ligne vide; un retour de ligne simple est gardé dans le
// paragraphe (adresse, liste courte)
export function paragraphes(message: string): string[][] {
  return message
    .split(/\n\s*\n/)
    .map((bloc) => bloc.split("\n").map((ligne) => ligne.trim()))
    .filter((lignes) => lignes.some((ligne) => ligne !== ""));
}

export type CandidatCommunication = Pick<Utilisateur, "anonymiseLe" | "recoitCommunications"> & {
  abonnement: Pick<Abonnement, "statut" | "graceJusquA"> | null;
};

// Reçoit la communication : Ami du Rûcher valide (RM-06), compte non anonymisé (US-28) et
// communications acceptées
export function estDestinataire(candidat: CandidatCommunication, maintenant: Date = new Date()): boolean {
  return candidat.anonymiseLe === null && candidat.recoitCommunications && estAmiDuRucher(candidat.abonnement, maintenant);
}

export type CodeProposable = Pick<
  CodePromo,
  "actif" | "reserveAmis" | "expireLe" | "utilisations" | "utilisationsMax"
>;

// Code promo qu'on peut annoncer aux Amis : réservé aux Amis (offre exclusive), actif, pas expiré et
// pas épuisé
export function estCodeProposable(code: CodeProposable, maintenant: Date = new Date()): boolean {
  const epuise = code.utilisationsMax !== null && code.utilisations >= code.utilisationsMax;
  return code.actif && code.reserveAmis && code.expireLe > maintenant && !epuise;
}

// Envois groupés : paquets d'au plus `taille` éléments, dans l'ordre
export function enPaquets<T>(elements: readonly T[], taille: number = TAILLE_PAQUET): T[][] {
  if (!Number.isInteger(taille) || taille < 1) throw new Error("La taille d'un paquet doit être un entier positif.");
  const paquets: T[][] = [];
  for (let i = 0; i < elements.length; i += taille) paquets.push(elements.slice(i, i + taille));
  return paquets;
}

// Adresse refusée par Resend pendant un envoi groupé, avec sa raison
export type CourrielRefuse = { courriel: string; raison: string };

// Nombre d'adresses refusées détaillées dans le message de /admin (les autres sont comptées)
export const REFUS_AFFICHES = 5;

export function messageEnvoi(envoyes: number, refuses: readonly CourrielRefuse[] = []): string {
  const debut =
    envoyes === 0
      ? "Aucun courriel n'a été envoyé."
      : envoyes === 1
        ? "Communication envoyée à 1 Ami du Rûcher."
        : `Communication envoyée à ${envoyes} Amis du Rûcher.`;
  if (refuses.length === 0) return debut;

  const details = refuses
    .slice(0, REFUS_AFFICHES)
    .map((r) => `${r.courriel} (${r.raison})`)
    .join("; ");
  const reste = refuses.length - REFUS_AFFICHES;
  const titre = refuses.length === 1 ? "1 adresse refusée par Resend" : `${refuses.length} adresses refusées par Resend`;
  return `${debut} ${titre} : ${details}${reste > 0 ? `; et ${reste} autre(s)` : ""}.`;
}
