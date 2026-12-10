import "server-only";

import type { Prisma } from "@prisma/client";
import { etatStock } from "@/lib/catalogue";

// Réservation du stock d'une commande (RM-01, RM-02). Chaque fonction reçoit la transaction de
// l'appelant : la réservation ou la libération est annulée avec le reste si une étape échoue.

type Transaction = Prisma.TransactionClient;

// Quantités réservées par les commandes EN_ATTENTE du client, par produit. Elles comptent dans son
// stock disponible (verifierQuantitePanier) : un nouveau « Payer » les libère avant de réserver.
// Accepte la transaction ou le client Prisma (lecture seule).
export async function quantitesReservees(
  client: Transaction,
  utilisateurId: string,
  produitIds?: string[],
): Promise<Map<string, number>> {
  const groupes = await client.ligneCommande.groupBy({
    by: ["produitId"],
    where: {
      commande: { utilisateurId, statut: "EN_ATTENTE" },
      ...(produitIds && { produitId: { in: produitIds } }),
    },
    _sum: { quantite: true },
  });
  return new Map(groupes.map((g) => [g.produitId, g._sum.quantite ?? 0]));
}

// Statut EN_STOCK / EPUISE selon le stock qui vient de changer (RM-11). Un brouillon le reste.
async function mettreAJourStatut(tx: Transaction, produitId: string) {
  const produit = await tx.produit.findUniqueOrThrow({
    where: { id: produitId },
    select: { statut: true, quantiteDisponible: true, epuiseLe: true },
  });
  if (produit.statut === "BROUILLON") return;
  const etat = etatStock(produit.quantiteDisponible, produit.epuiseLe);
  if (etat.statut !== produit.statut) {
    await tx.produit.update({ where: { id: produitId }, data: etat });
  }
}

// Retire la quantité du stock si, et seulement si, elle est disponible (RM-01).
// UPDATE … SET quantite = quantite − n WHERE quantite >= n AND statut = 'EN_STOCK' : la condition
// et l'écriture se font en une seule instruction, et la ligne reste verrouillée jusqu'à la fin de la
// transaction. Deux clients qui veulent le dernier exemplaire : le second attend le premier, puis ne
// trouve plus de ligne qui respecte la condition (count = 0). Aucune lecture-puis-écriture.
// Renvoie false si le stock ne suffit pas (ou si le produit n'est plus publié).
export async function reserverProduit(tx: Transaction, produitId: string, quantite: number): Promise<boolean> {
  const { count } = await tx.produit.updateMany({
    where: { id: produitId, statut: "EN_STOCK", quantiteDisponible: { gte: quantite } },
    data: { quantiteDisponible: { decrement: quantite } },
  });
  if (count === 0) return false;
  await mettreAJourStatut(tx, produitId); // dernier exemplaire vendu → EPUISE
  return true;
}

// Annule une commande EN_ATTENTE et remet ses produits en stock (RM-02).
// Utilisée par creerCommande (nouvelle commande du même client) et par l'expiration de la session
// Stripe (#64). Sans effet si la commande n'est plus EN_ATTENTE (déjà payée, annulée ou libérée) :
// le changement de statut se fait en premier, sous condition, donc le stock n'est jamais remis deux fois.
export async function libererReservation(tx: Transaction, commandeId: string): Promise<boolean> {
  const { count } = await tx.commande.updateMany({
    where: { id: commandeId, statut: "EN_ATTENTE" },
    data: { statut: "ANNULEE" },
  });
  if (count === 0) return false;

  // Ordre des produits fixe (par id), comme à la réservation, pour éviter les interblocages
  const lignes = await tx.ligneCommande.findMany({
    where: { commandeId },
    select: { produitId: true, quantite: true },
    orderBy: { produitId: "asc" },
  });
  for (const { produitId, quantite } of lignes) {
    await tx.produit.update({ where: { id: produitId }, data: { quantiteDisponible: { increment: quantite } } });
    await mettreAJourStatut(tx, produitId); // EPUISE → EN_STOCK si du stock revient
  }
  return true;
}

// Réserve de nouveau tout le stock d'une commande déjà ANNULEE (stock remis), quand Stripe confirme
// quand même son paiement (#63 : session payée juste avant son expiration, ou ancien onglet).
// Tout ou rien : si un produit manque, ce qui a déjà été réservé est remis et on renvoie false.
// Même ordre de produits que creerCommande, pour éviter les interblocages.
export async function reserverDeNouveau(tx: Transaction, commandeId: string): Promise<boolean> {
  const lignes = await tx.ligneCommande.findMany({
    where: { commandeId },
    select: { produitId: true, quantite: true },
    orderBy: { produitId: "asc" },
  });
  // Seule la quantité est vérifiée (pas le statut, contrairement à reserverProduit) : le client a
  // déjà payé, on honore l'achat si le stock existe, même si le produit a été dépublié entre-temps.
  const reservees: typeof lignes = [];
  for (const ligne of lignes) {
    const { count } = await tx.produit.updateMany({
      where: { id: ligne.produitId, quantiteDisponible: { gte: ligne.quantite } },
      data: { quantiteDisponible: { decrement: ligne.quantite } },
    });
    if (count === 0) {
      for (const r of reservees) {
        await tx.produit.update({ where: { id: r.produitId }, data: { quantiteDisponible: { increment: r.quantite } } });
        await mettreAJourStatut(tx, r.produitId);
      }
      return false;
    }
    reservees.push(ligne);
    await mettreAJourStatut(tx, ligne.produitId); // dernier exemplaire → EPUISE
  }
  return true;
}
