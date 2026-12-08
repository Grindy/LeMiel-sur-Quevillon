"use server";

// Création de la commande au clic sur « Payer ma commande » (US-02, #59).
// Tout se fait dans UNE transaction : si une étape échoue (stock insuffisant, erreur de BD),
// rien n'est réservé ni créé (ACID, RM-01).
// La session Stripe Checkout sera créée à partir de cette commande par #60.

import { revalidatePath } from "next/cache";
import { MESSAGE_HORS_ZONE } from "@/lib/adresse";
import {
  construireCommande,
  estAdresseLivrable,
  MESSAGE_ADRESSE_INTROUVABLE,
  MESSAGE_PANIER_VIDE,
  messageStockInsuffisant,
} from "@/lib/commande";
import { prisma } from "@/lib/prisma";
import { libererReservation, reserverProduit } from "@/lib/services/reservation";
import { ventesBrutesAnnee } from "@/lib/services/ventes";
import { obtenirSession } from "@/lib/session";
import { anneeCivile } from "@/lib/taxes";

export type ResultatCommande =
  | { ok: true; message: string; commandeId: string; numero: number }
  | { ok: false; message: string };

// Refus levé dans la transaction pour l'annuler (les réservations déjà faites sont défaites)
class RefusCommande extends Error {}

export async function creerCommande(adresseId: string): Promise<ResultatCommande> {
  const session = await obtenirSession();
  if (!session) return { ok: false, message: "Connectez-vous pour passer une commande." };
  const utilisateurId = session.utilisateur.id;
  if (typeof adresseId !== "string" || adresseId === "") {
    return { ok: false, message: MESSAGE_ADRESSE_INTROUVABLE };
  }

  const maintenant = new Date();
  try {
    // Lecture seule, hors de la transaction : ventes payées de l'année pour le seuil (RM-17)
    const ventesAnneeEnCents = await ventesBrutesAnnee(anneeCivile(maintenant));

    const commande = await prisma.$transaction(async (tx) => {
      // 1. Adresse du client connecté seulement (RM-08), revalidée (RM-03)
      const adresse = await tx.adresse.findFirst({ where: { id: adresseId, utilisateurId } });
      if (!adresse) throw new RefusCommande(MESSAGE_ADRESSE_INTROUVABLE);
      if (!estAdresseLivrable(adresse)) throw new RefusCommande(MESSAGE_HORS_ZONE);

      // 2. Une seule commande en attente par client : un 2e clic sur « Payer » (ou un retour de
      //    Stripe suivi d'un nouvel essai) annule la précédente et remet son stock (RM-02).
      const enAttente = await tx.commande.findMany({
        where: { utilisateurId, statut: "EN_ATTENTE" },
        select: { id: true },
      });
      for (const { id } of enAttente) await libererReservation(tx, id);

      // 3. Lignes du panier, dans un ordre fixe (par produit) : deux transactions verrouillent
      //    les produits dans le même ordre, ce qui évite les interblocages.
      const lignesPanier = await tx.produitPanier.findMany({
        where: { panier: { utilisateurId } },
        select: { produitId: true, quantite: true },
        orderBy: { produitId: "asc" },
      });
      if (lignesPanier.length === 0) throw new RefusCommande(MESSAGE_PANIER_VIDE);

      // 4. Réservation atomique de chaque produit (RM-01)
      for (const { produitId, quantite } of lignesPanier) {
        if (!(await reserverProduit(tx, produitId, quantite))) {
          const produit = await tx.produit.findUnique({ where: { id: produitId }, select: { nom: true } });
          throw new RefusCommande(messageStockInsuffisant(produit?.nom ?? null));
        }
      }

      // 5. Prix relus APRÈS le verrouillage : ce sont ceux de la BD au moment de la commande (RM-12)
      const produits = await tx.produit.findMany({
        where: { id: { in: lignesPanier.map((l) => l.produitId) } },
        select: { id: true, nom: true, format: true, saison: true, annee: true, statutTaxe: true, prixEnCents: true },
      });
      const parId = new Map(produits.map((p) => [p.id, p]));
      const lignes = lignesPanier.map(({ produitId, quantite }) => {
        const produit = parId.get(produitId);
        if (!produit) throw new Error(`Produit ${produitId} réservé mais introuvable.`); // impossible : il vient d'être réservé
        return { produit, quantite };
      });

      // 6. Commande EN_ATTENTE avec ses lignes copiées (RM-07) et expireLe = +30 min (RM-02).
      //    Le panier n'est pas vidé ici : il le sera quand le paiement sera confirmé (#63).
      return tx.commande.create({
        data: construireCommande({ utilisateurId, lignes, adresse, ventesAnneeEnCents, maintenant }),
        select: { id: true, numero: true },
      });
    });

    revalidatePath("/panier");
    revalidatePath("/produits");
    return {
      ok: true,
      commandeId: commande.id,
      numero: commande.numero,
      message: `Commande n° ${commande.numero} créée : vos produits sont réservés 30 minutes.`,
    };
  } catch (erreur) {
    if (erreur instanceof RefusCommande) return { ok: false, message: erreur.message };
    console.error("Création de la commande impossible :", erreur);
    return { ok: false, message: "La commande n'a pas pu être créée. Veuillez réessayer." };
  }
}
