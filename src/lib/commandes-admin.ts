// Liste des commandes de tous les clients dans /admin/commandes (#179, critère A7; RM-08).
// Module PUR (pas de « server-only ») : testé par Vitest, utilisé par la page et par le service
// listerCommandesAdmin() (src/lib/services/commandes.ts).

import type { StatutCommande } from "@prisma/client";
import { z } from "zod";
import { libelleStatutCommande } from "@/lib/format";

// Assez pour une saison de ventes de l'organisme sur une page, sans tout charger d'un coup
export const COMMANDES_PAR_PAGE = 50;

export const STATUTS_COMMANDE = ["PAYEE", "EN_ATTENTE", "ANNULEE", "REMBOURSEE"] as const satisfies readonly StatutCommande[];

export type FiltresCommandesAdmin = {
  statut: StatutCommande | null; // null : toutes les commandes
  page: number; // à partir de 1
};

// Paramètres de l'adresse (/admin/commandes?statut=PAYEE&page=2). Un paramètre absent, répété
// (?page=1&page=2 donne un tableau) ou invalide prend sa valeur par défaut : l'administrateur voit
// toujours une liste plutôt qu'une erreur. La page est un entier écrit en chiffres seulement
// (« 1.5 », « 1e3 », « -2 », « 0 » refusés) et bornée pour rester raisonnable.
const schemaFiltres = z.object({
  statut: z.enum(STATUTS_COMMANDE).optional().catch(undefined),
  page: z
    .string()
    .regex(/^\d{1,6}$/)
    .transform((texte) => Number.parseInt(texte, 10))
    .pipe(z.number().int().min(1))
    .optional()
    .catch(undefined),
});

export function lireFiltresCommandesAdmin(parametres: {
  statut?: string | string[];
  page?: string | string[];
}): FiltresCommandesAdmin {
  const { statut, page } = schemaFiltres.parse({
    statut: typeof parametres.statut === "string" ? parametres.statut : undefined,
    page: typeof parametres.page === "string" ? parametres.page : undefined,
  });
  return { statut: statut ?? null, page: page ?? 1 };
}

// Page demandée ramenée entre 1 et la dernière page (une page trop grande montre la dernière), avec
// le nombre de commandes à sauter pour la requête.
export function pagination(total: number, page: number) {
  const nombrePages = Math.max(1, Math.ceil(total / COMMANDES_PAR_PAGE));
  const pageCourante = Math.min(Math.max(1, page), nombrePages);
  return { pageCourante, nombrePages, sauter: (pageCourante - 1) * COMMANDES_PAR_PAGE };
}

// Statut de paiement affiché à l'administrateur. Une commande EN_ATTENTE dont la réservation est
// finie attend encore le webhook checkout.session.expired (#64) qui l'annulera : on l'indique, pour
// que l'administrateur ne pense pas qu'un client est en train de payer.
export function libelleStatutAdmin(commande: { statut: StatutCommande; expireLe: Date }, maintenant: Date): string {
  if (commande.statut === "EN_ATTENTE" && commande.expireLe <= maintenant) {
    return "En attente — réservation expirée";
  }
  return libelleStatutCommande(commande.statut);
}

// Adresse d'une page de la liste, en gardant le filtre (page 1 et « toutes » omises)
export function adresseListe(filtres: FiltresCommandesAdmin): string {
  const parametres = new URLSearchParams();
  if (filtres.statut) parametres.set("statut", filtres.statut);
  if (filtres.page > 1) parametres.set("page", String(filtres.page));
  const requete = parametres.toString();
  return requete ? `/admin/commandes?${requete}` : "/admin/commandes";
}
