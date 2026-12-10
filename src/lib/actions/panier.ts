"use server";

// Actions du panier (US-02 #53, US-10 #54). Chacune vérifie la session côté serveur et ne touche
// qu'au panier de l'utilisateur connecté. Le stock est vérifié à chaque ajout ou hausse de quantité
// (RM-11), mais pas réservé : la réservation se fait à la création de la commande (RM-01, #59).
// Le prix n'est jamais lu du navigateur : il est relu dans la BD au calcul du récapitulatif (RM-12).
// Panier d'un invité (témoin) : #120. En attendant, l'invité est invité à se connecter.

import { Prisma } from "@prisma/client";
import { revalidatePath } from "next/cache";
import { lireQuantite, MESSAGE_QUANTITE_INVALIDE, verifierQuantitePanier } from "@/lib/panier";
import { prisma } from "@/lib/prisma";
import { quantitesReservees } from "@/lib/services/reservation";
import { obtenirSession } from "@/lib/session";
import { ACTION_A_VENIR, type EtatAction } from "./etat";

const NON_CONNECTE: EtatAction = {
  ok: false,
  message: "Connectez-vous ou créez un compte pour ajouter des produits à votre panier.",
};
const ERREUR_PANIER: EtatAction = {
  ok: false,
  message: "Le panier n'a pas pu être mis à jour. Veuillez réessayer.",
};

// Refus levé dans la transaction pour l'annuler (l'incrément déjà écrit est défait)
class RefusPanier extends Error {}

// Deux premiers ajouts simultanés (double clic, deux onglets) peuvent créer le même panier ou la
// même ligne en même temps : le second lève P2002 (clé unique). On le refait une fois; il trouve
// alors la ligne créée par le premier et l'incrémente.
async function avecReessai<T>(operation: () => Promise<T>): Promise<T> {
  try {
    return await operation();
  } catch (erreur) {
    if (erreur instanceof Prisma.PrismaClientKnownRequestError && erreur.code === "P2002") {
      return operation();
    }
    throw erreur;
  }
}

function lireProduitId(valeur: unknown): string | null {
  return typeof valeur === "string" && valeur !== "" ? valeur : null;
}

// Formulaire d'une card du catalogue : champs « produitId » et « quantite ».
// La quantité s'ajoute à celle déjà dans le panier; le total ne peut dépasser le stock (#54).
export async function ajouterAuPanier(_etat: EtatAction, formData: FormData): Promise<EtatAction> {
  const session = await obtenirSession();
  if (!session) return NON_CONNECTE;
  const utilisateurId = session.utilisateur.id;

  const produitId = lireProduitId(formData.get("produitId"));
  const quantite = lireQuantite(formData.get("quantite"), 1);
  if (!produitId || quantite === null) return { ok: false, message: MESSAGE_QUANTITE_INVALIDE };

  try {
    const nom = await avecReessai(() =>
      prisma.$transaction(async (tx) => {
        const produit = await tx.produit.findUnique({
          where: { id: produitId },
          select: { nom: true, statut: true, quantiteDisponible: true },
        });
        // Exemplaires déjà réservés par une commande en attente du client : ils restent à lui (#59)
        const reserve = (await quantitesReservees(tx, utilisateurId, [produitId])).get(produitId) ?? 0;
        // Produit introuvable ou épuisé : refusé avant de créer le panier
        const disponible = verifierQuantitePanier(produit, quantite, reserve);
        if (!disponible.succes) throw new RefusPanier(disponible.message);

        const panier = await tx.panier.upsert({
          where: { utilisateurId },
          create: { utilisateurId },
          update: {},
          select: { id: true },
        });
        // Incrément atomique (UPDATE … SET quantite = quantite + n) : la ligne est verrouillée
        // jusqu'à la fin de la transaction, donc deux ajouts simultanés s'additionnent au lieu
        // de s'écraser. Le total est vérifié après; s'il dépasse le stock, tout est annulé.
        const ligne = await tx.produitPanier.upsert({
          where: { panierId_produitId: { panierId: panier.id, produitId } },
          create: { panierId: panier.id, produitId, quantite },
          update: { quantite: { increment: quantite } },
          select: { quantite: true },
        });
        const total = verifierQuantitePanier(produit, ligne.quantite, reserve);
        if (!total.succes) throw new RefusPanier(total.message);
        return produit?.nom;
      }),
    );
    revalidatePath("/panier");
    revalidatePath("/produits"); // bouton « +🛒 » désactivé si le client a maintenant tout le stock (#140)
    return { ok: true, message: `${quantite} × « ${nom} » ajouté au panier.` };
  } catch (erreur) {
    if (erreur instanceof RefusPanier) return { ok: false, message: erreur.message };
    console.error("Ajout au panier impossible :", erreur);
    return ERREUR_PANIER;
  }
}

// Sélecteur de quantité d'une ligne du panier. 0 retire la ligne. Une baisse est toujours permise
// (même si le produit est devenu épuisé); une hausse est vérifiée selon le stock (#54).
export async function changerQuantite(produitId: string, quantite: number): Promise<EtatAction> {
  const session = await obtenirSession();
  if (!session) return NON_CONNECTE;

  const id = lireProduitId(produitId);
  const nouvelle = lireQuantite(quantite, 0);
  if (!id || nouvelle === null) return { ok: false, message: MESSAGE_QUANTITE_INVALIDE };
  if (nouvelle === 0) return retirerDuPanier(id);

  try {
    const etat = await prisma.$transaction(async (tx): Promise<EtatAction> => {
      // Filtre sur le panier de l'utilisateur connecté : jamais la ligne d'un autre client
      const ligne = await tx.produitPanier.findFirst({
        where: { produitId: id, panier: { utilisateurId: session.utilisateur.id } },
        select: {
          panierId: true,
          quantite: true,
          produit: { select: { statut: true, quantiteDisponible: true } },
        },
      });
      if (!ligne) return { ok: false, message: "Ce produit n'est pas dans votre panier." };

      if (nouvelle > ligne.quantite) {
        const reserve = (await quantitesReservees(tx, session.utilisateur.id, [id])).get(id) ?? 0;
        const verification = verifierQuantitePanier(ligne.produit, nouvelle, reserve);
        if (!verification.succes) return { ok: false, message: verification.message };
      }

      await tx.produitPanier.update({
        where: { panierId_produitId: { panierId: ligne.panierId, produitId: id } },
        data: { quantite: nouvelle },
      });
      return { ok: true, message: "La quantité est modifiée." };
    });
    if (etat?.ok) {
      revalidatePath("/panier");
      revalidatePath("/produits"); // le bouton « +🛒 » peut redevenir actif (#140)
    }
    return etat;
  } catch (erreur) {
    console.error("Changement de quantité impossible :", erreur);
    return ERREUR_PANIER;
  }
}

// Bouton ✕ d'une ligne du panier
export async function retirerDuPanier(produitId: string): Promise<EtatAction> {
  const session = await obtenirSession();
  if (!session) return NON_CONNECTE;

  const id = lireProduitId(produitId);
  if (!id) return { ok: false, message: "Ce produit n'est pas dans votre panier." };

  try {
    // deleteMany filtré sur le panier de l'utilisateur connecté (jamais celui d'un autre client)
    const { count } = await prisma.produitPanier.deleteMany({
      where: { produitId: id, panier: { utilisateurId: session.utilisateur.id } },
    });
    if (count === 0) return { ok: false, message: "Ce produit n'est pas dans votre panier." };
  } catch (erreur) {
    console.error("Retrait du panier impossible :", erreur);
    return ERREUR_PANIER;
  }

  revalidatePath("/panier");
  revalidatePath("/produits"); // le bouton « +🛒 » redevient actif (#140)
  return { ok: true, message: "Le produit est retiré du panier." };
}

// Formulaire « Vous avez un code promo? » : champ « code » (RM-06, RM-10).
// Le code valide est enregistré dans Panier.codePromoId (un seul code à la fois, US-19),
// puis recopié dans Commande.codePromoId au paiement.
export async function appliquerCodePromo(_etat: EtatAction, formData: FormData): Promise<EtatAction> {
  void formData;
  return ACTION_A_VENIR;
}
