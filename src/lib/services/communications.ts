import "server-only";

// Lecture des destinataires et des codes promo des communications aux Amis du Rûcher (US-18, #98).
// Les règles sont dans src/lib/communication.ts (pur, testé).

import { estCodeProposable, estDestinataire } from "@/lib/communication";
import { prisma } from "@/lib/prisma";

export type DestinataireCommunication = { id: string; prenom: string; courriel: string };

// Id des utilisateurs qui ont déjà reçu ce contenu (#168, table EnvoiCommunication)
export async function destinatairesDejaServis(empreinte: string): Promise<string[]> {
  const envois = await prisma.envoiCommunication.findMany({ where: { empreinte }, select: { utilisateurId: true } });
  return envois.map((envoi) => envoi.utilisateurId);
}

// Note les Amis qui ont reçu ce contenu, après chaque paquet accepté par Resend. skipDuplicates : deux
// envois simultanés (double clic) ne se gênent pas.
export async function noterEnvois(empreinte: string, utilisateurIds: string[]): Promise<void> {
  if (utilisateurIds.length === 0) return;
  await prisma.envoiCommunication.createMany({
    data: utilisateurIds.map((utilisateurId) => ({ empreinte, utilisateurId })),
    skipDuplicates: true,
  });
}

// Amis du Rûcher valides (RM-06; abonnement annulé pour la fin de la période payée compris, RM-09)
// qui acceptent les communications. La requête écarte déjà les statuts qui ne sont jamais valides;
// estDestinataire() tranche la période de grâce (EN_RETARD).
export async function listerDestinataires(maintenant: Date = new Date()): Promise<DestinataireCommunication[]> {
  const candidats = await prisma.utilisateur.findMany({
    where: {
      anonymiseLe: null,
      recoitCommunications: true,
      abonnement: { statut: { in: ["ACTIF", "EN_RETARD"] } },
    },
    select: {
      id: true,
      prenom: true,
      courriel: true,
      anonymiseLe: true,
      recoitCommunications: true,
      abonnement: { select: { statut: true, graceJusquA: true } },
    },
    orderBy: { creeLe: "asc" },
  });
  return candidats
    .filter((candidat) => estDestinataire(candidat, maintenant))
    .map(({ id, prenom, courriel }) => ({ id, prenom, courriel }));
}

// Codes promo réservés aux Amis qu'on peut encore annoncer (actifs, pas expirés, pas épuisés)
export async function listerCodesProposables(maintenant: Date = new Date()) {
  const codes = await prisma.codePromo.findMany({
    where: { actif: true, reserveAmis: true, expireLe: { gt: maintenant } },
    orderBy: { expireLe: "asc" },
  });
  return codes.filter((code) => estCodeProposable(code, maintenant));
}
