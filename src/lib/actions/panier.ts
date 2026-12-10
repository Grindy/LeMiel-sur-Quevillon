"use server";

// Actions du panier (US-02 #53, US-10 #54). Chacune vérifie la session côté serveur et ne touche
// qu'au panier de l'utilisateur connecté. Le stock est vérifié à chaque ajout ou hausse de quantité
// (RM-11), mais pas réservé : la réservation se fait à la création de la commande (RM-01, #59).
// Le prix n'est jamais lu du navigateur : il est relu dans la BD au calcul du récapitulatif (RM-12).
// Invité (#120) : les mêmes actions modifient le témoin du panier d'invité, avec les mêmes règles
// de stock; fusionnerPanierInvite() le verse dans le panier du compte après la connexion.

import { Prisma } from "@prisma/client";
import { revalidatePath } from "next/cache";
import { etatDemo } from "@/lib/mode-demo";
import { lireQuantite, MESSAGE_QUANTITE_INVALIDE, QUANTITE_MAX_LIGNE, verifierQuantitePanier } from "@/lib/panier";
import {
  fusionDejaFaite,
  MESSAGE_LIGNE_PLEINE,
  MESSAGE_PANIER_PLEIN,
  quantiteApresFusion,
  quantiteInvite,
  remplacerLigne,
} from "@/lib/panier-invite";
import { prisma } from "@/lib/prisma";
import {
  ecrireTemoinPanier,
  lireJetonTemoin,
  lireTemoinPanier,
  supprimerTemoinPanier,
} from "@/lib/services/panier-invite";
import { quantitesReservees } from "@/lib/services/reservation";
import { obtenirSession } from "@/lib/session";
import { ACTION_A_VENIR, type EtatAction } from "./etat";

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

const PAS_DANS_LE_PANIER: EtatAction = { ok: false, message: "Ce produit n'est pas dans votre panier." };

function revaliderPanier() {
  revalidatePath("/panier");
  revalidatePath("/produits"); // état du bouton « +🛒 » (#140)
}

// Formulaire d'une card du catalogue : champs « produitId » et « quantite ».
// La quantité s'ajoute à celle déjà dans le panier; le total ne peut dépasser le stock (#54).
export async function ajouterAuPanier(_etat: EtatAction, formData: FormData): Promise<EtatAction> {
  const produitId = lireProduitId(formData.get("produitId"));
  const quantite = lireQuantite(formData.get("quantite"), 1);
  if (!produitId || quantite === null) return { ok: false, message: MESSAGE_QUANTITE_INVALIDE };

  const session = await obtenirSession();
  if (!session) return ajouterAuPanierInvite(produitId, quantite);
  const utilisateurId = session.utilisateur.id;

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
    revaliderPanier();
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
  const id = lireProduitId(produitId);
  const nouvelle = lireQuantite(quantite, 0);
  if (!id || nouvelle === null) return { ok: false, message: MESSAGE_QUANTITE_INVALIDE };
  if (nouvelle === 0) return retirerDuPanier(id);

  const session = await obtenirSession();
  if (!session) return changerQuantiteInvite(id, nouvelle);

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
      if (!ligne) return PAS_DANS_LE_PANIER;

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
      revaliderPanier();
    }
    return etat;
  } catch (erreur) {
    console.error("Changement de quantité impossible :", erreur);
    return ERREUR_PANIER;
  }
}

// Bouton ✕ d'une ligne du panier
export async function retirerDuPanier(produitId: string): Promise<EtatAction> {
  const id = lireProduitId(produitId);
  if (!id) return PAS_DANS_LE_PANIER;

  const session = await obtenirSession();
  if (!session) {
    const lignes = await lireTemoinPanier();
    if (quantiteInvite(lignes, id) === 0) return PAS_DANS_LE_PANIER;
    await ecrireTemoinPanier(remplacerLigne(lignes, id, 0) ?? lignes);
    revaliderPanier();
    return { ok: true, message: "Le produit est retiré du panier." };
  }

  try {
    // deleteMany filtré sur le panier de l'utilisateur connecté (jamais celui d'un autre client)
    const { count } = await prisma.produitPanier.deleteMany({
      where: { produitId: id, panier: { utilisateurId: session.utilisateur.id } },
    });
    if (count === 0) return PAS_DANS_LE_PANIER;
  } catch (erreur) {
    console.error("Retrait du panier impossible :", erreur);
    return ERREUR_PANIER;
  }

  revaliderPanier();
  return { ok: true, message: "Le produit est retiré du panier." };
}

// Panier d'invité (#120) : même vérification du stock qu'un client (RM-11, #54), sans réservation.
// Le témoin ne garde que l'identifiant du produit et la quantité; le produit est relu dans la BD.
async function ajouterAuPanierInvite(produitId: string, quantite: number): Promise<EtatAction> {
  try {
    const lignes = await lireTemoinPanier();
    const produit = await prisma.produit.findUnique({
      where: { id: produitId },
      select: { nom: true, statut: true, quantiteDisponible: true },
    });
    const total = quantiteInvite(lignes, produitId) + quantite;
    // Le témoin garde au plus QUANTITE_MAX_LIGNE par produit (revue #161) : refus clair plutôt
    // qu'une ligne ramenée en silence à la lecture
    if (total > QUANTITE_MAX_LIGNE) return { ok: false, message: MESSAGE_LIGNE_PLEINE };
    const verification = verifierQuantitePanier(produit, total);
    if (!verification.succes) return { ok: false, message: verification.message };

    const nouvelles = remplacerLigne(lignes, produitId, verification.quantite);
    if (!nouvelles) return { ok: false, message: MESSAGE_PANIER_PLEIN };
    await ecrireTemoinPanier(nouvelles);
    revaliderPanier();
    return { ok: true, message: `${quantite} × « ${produit?.nom} » ajouté au panier.` };
  } catch (erreur) {
    console.error("Ajout au panier d'invité impossible :", erreur);
    return ERREUR_PANIER;
  }
}

async function changerQuantiteInvite(produitId: string, nouvelle: number): Promise<EtatAction> {
  try {
    const lignes = await lireTemoinPanier();
    const actuelle = quantiteInvite(lignes, produitId);
    if (actuelle === 0) return PAS_DANS_LE_PANIER;

    if (nouvelle > actuelle) {
      const produit = await prisma.produit.findUnique({
        where: { id: produitId },
        select: { statut: true, quantiteDisponible: true },
      });
      const verification = verifierQuantitePanier(produit, nouvelle);
      if (!verification.succes) return { ok: false, message: verification.message };
    }

    await ecrireTemoinPanier(remplacerLigne(lignes, produitId, nouvelle) ?? lignes);
    revaliderPanier();
    return { ok: true, message: "La quantité est modifiée." };
  } catch (erreur) {
    console.error("Changement de quantité du panier d'invité impossible :", erreur);
    return ERREUR_PANIER;
  }
}

// Fusion du panier d'invité (#120), appelée par FusionPanier (layout) dès qu'une personne connectée
// a encore le témoin : après la connexion ou l'inscription, peu importe la page de retour. Les
// quantités s'additionnent sans dépasser le stock (quantiteApresFusion); les produits introuvables,
// en brouillon ou épuisés sont ignorés. Le témoin est supprimé dans la même réponse : recharger la
// page ne refait pas la fusion. Le panier du compte est verrouillé (SELECT … FOR UPDATE) pendant la
// transaction. Deux requêtes parties avec le même témoin (deux onglets rafraîchis par Clerk après la
// connexion) ne fusionnent qu'une fois (revue #161) : la première note le jeton du témoin dans
// Panier.jetonInviteFusionne, la seconde le trouve sous le verrou et ne change rien.
export async function fusionnerPanierInvite(): Promise<void> {
  const session = await obtenirSession();
  if (!session) return; // déconnecté entre-temps : le témoin reste pour plus tard
  if (etatDemo() !== null) {
    await supprimerTemoinPanier(); // utilisateur de démonstration : pas de fiche en BD
    return;
  }

  const lignes = await lireTemoinPanier();
  if (lignes.length === 0) {
    await supprimerTemoinPanier(); // témoin vide ou illisible
    return;
  }
  const utilisateurId = session.utilisateur.id;
  const ids = lignes.map((l) => l.produitId).sort();
  const jeton = await lireJetonTemoin();

  try {
    await avecReessai(() =>
      prisma.$transaction(async (tx) => {
        const panier = await tx.panier.upsert({
          where: { utilisateurId },
          create: { utilisateurId },
          update: {},
          select: { id: true },
        });
        // Verrou du panier jusqu'à la fin de la transaction : une 2e fusion attend la 1re, puis lit
        // le jeton qu'elle a noté
        await tx.$queryRaw`SELECT id FROM "Panier" WHERE id = ${panier.id} FOR UPDATE`;
        const { jetonInviteFusionne } = await tx.panier.findUniqueOrThrow({
          where: { id: panier.id },
          select: { jetonInviteFusionne: true },
        });
        if (fusionDejaFaite(jetonInviteFusionne, jeton)) return;

        const [produits, existantes, reservees] = await Promise.all([
          tx.produit.findMany({
            where: { id: { in: ids } },
            select: { id: true, statut: true, quantiteDisponible: true },
          }),
          tx.produitPanier.findMany({
            where: { panierId: panier.id, produitId: { in: ids } },
            select: { produitId: true, quantite: true },
          }),
          quantitesReservees(tx, utilisateurId, ids),
        ]);
        const produitParId = new Map(produits.map((p) => [p.id, p]));
        const dansLeCompte = new Map(existantes.map((l) => [l.produitId, l.quantite]));

        for (const produitId of ids) {
          const quantite = quantiteApresFusion(
            produitParId.get(produitId) ?? null,
            dansLeCompte.get(produitId) ?? 0,
            quantiteInvite(lignes, produitId),
            reservees.get(produitId) ?? 0,
          );
          if (quantite === null) continue;
          await tx.produitPanier.upsert({
            where: { panierId_produitId: { panierId: panier.id, produitId } },
            create: { panierId: panier.id, produitId, quantite },
            update: { quantite },
          });
        }
        if (jeton) await tx.panier.update({ where: { id: panier.id }, data: { jetonInviteFusionne: jeton } });
      }),
    );
    await supprimerTemoinPanier();
    revaliderPanier();
  } catch (erreur) {
    // Le témoin est gardé : la fusion sera réessayée au prochain chargement d'une page
    console.error("Fusion du panier d'invité impossible :", erreur);
  }
}

// Formulaire « Vous avez un code promo? » : champ « code » (RM-06, RM-10).
// Le code valide est enregistré dans Panier.codePromoId (un seul code à la fois, US-19),
// puis recopié dans Commande.codePromoId au paiement.
export async function appliquerCodePromo(_etat: EtatAction, formData: FormData): Promise<EtatAction> {
  void formData;
  return ACTION_A_VENIR;
}
