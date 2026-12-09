// Fonctions d'affichage partagées (utilisables côté serveur et côté client).
import type { Saison, StatutCommande } from "@prisma/client";

const formateurPrix = new Intl.NumberFormat("fr-CA", {
  style: "currency",
  currency: "CAD",
});

// Les montants sont stockés en cents (Int) : 1300 → « 13,00 $ »
export function formaterPrix(cents: number): string {
  return formateurPrix.format(cents / 100);
}

const libellesSaison: Record<Saison, string> = {
  PRINTEMPS: "Printemps",
  ETE: "Été",
  AUTOMNE: "Automne",
  HIVER: "Hiver",
};

export function libelleSaison(saison: Saison): string {
  return libellesSaison[saison];
}

// Version courte pour les tableaux étroits (tableau de bord admin)
const libellesSaisonCourts: Record<Saison, string> = {
  PRINTEMPS: "Print",
  ETE: "Été",
  AUTOMNE: "Aut",
  HIVER: "Hiv",
};

export function libelleSaisonCourt(saison: Saison): string {
  return libellesSaisonCourts[saison];
}

const formateurDate = new Intl.DateTimeFormat("fr-CA", { dateStyle: "long" });

export function formaterDate(date: Date): string {
  return formateurDate.format(date);
}

// Heure à la québécoise, comme dans les maquettes (« 15h20 »), à l'heure du Québec peu importe le
// fuseau du serveur (Vercel est en UTC). Ex. fin de la réservation d'une commande (RM-02, #68).
const formateurHeure = new Intl.DateTimeFormat("fr-CA", {
  hour: "numeric",
  minute: "2-digit",
  hourCycle: "h23",
  timeZone: "America/Toronto",
});

export function formaterHeure(date: Date): string {
  const parties = formateurHeure.formatToParts(date);
  const valeur = (type: string) => parties.find((p) => p.type === type)?.value ?? "";
  return `${valeur("hour")}h${valeur("minute")}`;
}

// Libellés des statuts de commande affichés au client (US-27)
const libellesStatutCommande: Record<StatutCommande, string> = {
  EN_ATTENTE: "En attente de paiement",
  PAYEE: "Payée",
  ANNULEE: "Annulée — paiement non finalisé",
  REMBOURSEE: "Remboursée",
};

export function libelleStatutCommande(statut: StatutCommande): string {
  return libellesStatutCommande[statut];
}

// Numéro de commande lu dans l'adresse /compte/commandes/[numero] : entier positif seulement
// (« 12 » → 12; « 0 », « -1 », « 1.5 », « abc », « 12abc » → null). Borné pour rester un Int de PostgreSQL.
export function lireNumeroCommande(valeur: string): number | null {
  if (!/^\d{1,9}$/.test(valeur)) return null;
  const numero = Number(valeur);
  return numero > 0 ? numero : null;
}
