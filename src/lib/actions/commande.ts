"use server";

// Création de la commande au clic sur « Payer ma commande » (US-02, #59).
// Tout se fait dans UNE transaction : si une étape échoue (stock insuffisant, erreur de BD),
// rien n'est réservé ni créé (ACID, RM-01).
// Ensuite, la session Stripe Checkout est créée à partir de la commande (#60) et le navigateur
// est redirigé vers la page de paiement de Stripe.

import type { Prisma } from "@prisma/client";
import { revalidatePath } from "next/cache";
import { MESSAGE_HORS_ZONE } from "@/lib/validation/adresse";
import { MESSAGE_CODE_INVALIDE, verifierCodePromo } from "@/lib/code-promo";
import {
  construireCommande,
  estAdresseLivrable,
  MESSAGE_ADRESSE_INTROUVABLE,
  MESSAGE_PANIER_VIDE,
  messageStockInsuffisant,
} from "@/lib/commande";
import { MESSAGE_TROP_DE_REQUETES } from "@/lib/limite-requetes";
import { origineDuSite } from "@/lib/origine";
import { prisma } from "@/lib/prisma";
import { MESSAGE_MONTANT_MINIMUM, sousMontantMinimum } from "@/lib/checkout";
import { creerSessionCheckout, expirerSessionsCheckout } from "@/lib/services/checkout";
import { utilisationsEnCours } from "@/lib/services/codes-promo";
import { requetePermise } from "@/lib/services/limite-requetes";
import { libererReservation, reserverProduit } from "@/lib/services/reservation";
import { ventesBrutesAnnee } from "@/lib/services/ventes";
import { obtenirSession } from "@/lib/session";
import { anneeCivile } from "@/lib/taxes";
import { identifiant } from "@/lib/validation/commun";

export type ResultatCommande =
  | { ok: true; message: string; commandeId: string; numero: number; urlPaiement: string }
  | { ok: false; message: string };

// Refus levé dans la transaction pour l'annuler (les réservations déjà faites sont défaites)
class RefusCommande extends Error {}

export async function creerCommande(adresseId: string): Promise<ResultatCommande> {
  const session = await obtenirSession();
  if (!session) return { ok: false, message: "Connectez-vous pour passer une commande." };
  const utilisateurId = session.utilisateur.id;
  // Argument venu du navigateur, validé (#174) : une valeur inventée donne « introuvable »
  if (!identifiant.safeParse(adresseId).success) return { ok: false, message: MESSAGE_ADRESSE_INTROUVABLE };
  // ENF-04 : 10 « Payer » par minute au plus (chaque essai crée une session Stripe). Après les
  // vérifications qui ne touchent ni la BD ni Stripe, qui ne consomment donc pas le quota.
  if (!(await requetePermise("paiement", utilisateurId))) return { ok: false, message: MESSAGE_TROP_DE_REQUETES };

  const maintenant = new Date();
  try {
    // Lecture seule, hors de la transaction : ventes payées de l'année pour le seuil (RM-17)
    const ventesAnneeEnCents = await ventesBrutesAnnee(anneeCivile(maintenant));

    const { commande, sessionsAExpirer } = await prisma.$transaction(async (tx) => {
      // 1. Adresse du client connecté seulement (RM-08), revalidée (RM-03)
      const adresse = await tx.adresse.findFirst({ where: { id: adresseId, utilisateurId } });
      if (!adresse) throw new RefusCommande(MESSAGE_ADRESSE_INTROUVABLE);
      if (!estAdresseLivrable(adresse)) throw new RefusCommande(MESSAGE_HORS_ZONE);

      // 2. Une seule commande en attente par client : un 2e clic sur « Payer » (ou un retour de
      //    Stripe suivi d'un nouvel essai) annule la précédente et remet son stock (RM-02).
      //    Sa session Stripe est gardée pour être expirée après la transaction (étape 8) : sinon
      //    elle resterait payable jusqu'à 31 min pour une commande annulée dont le stock a pu être
      //    vendu à quelqu'un d'autre (survente).
      const enAttente = await tx.commande.findMany({
        where: { utilisateurId, statut: "EN_ATTENTE" },
        select: { id: true, stripeCheckoutSessionId: true },
      });
      const sessionsAExpirer: string[] = [];
      for (const { id, stripeCheckoutSessionId } of enAttente) {
        if ((await libererReservation(tx, id)) && stripeCheckoutSessionId) {
          sessionsAExpirer.push(stripeCheckoutSessionId);
        }
      }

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

      // 6. Code promo du panier (US-19, #101), revalidé : il a pu expirer, être épuisé ou désactivé,
      //    ou le client a pu perdre son statut d'Ami depuis « Appliquer » (RM-06, RM-10). Sa ligne
      //    est verrouillée : deux clients ne peuvent pas prendre la dernière utilisation en même
      //    temps (les commandes EN_ATTENTE d'autres clients comptent, utilisationsEnCours).
      const codePromo = await codePromoValide(tx, utilisateurId, session.estAbonne, maintenant);

      // 7. Commande EN_ATTENTE avec ses lignes copiées (RM-07) et expireLe = +30 min (RM-02).
      //    Le panier n'est pas vidé ici : il le sera quand le paiement sera confirmé (#63).
      //    Un total sous le minimum de Stripe (ex. code promo de 100 %) est refusé ici : la
      //    transaction est annulée et le stock réservé à l'étape 4 est remis (revue #164).
      const donneesCommande = construireCommande({ utilisateurId, lignes, adresse, ventesAnneeEnCents, codePromo, maintenant });
      if (sousMontantMinimum(donneesCommande.totalEnCents)) throw new RefusCommande(MESSAGE_MONTANT_MINIMUM);
      const commande = await tx.commande.create({
        data: donneesCommande,
        select: {
          id: true,
          numero: true,
          tpsEnCents: true,
          tvqEnCents: true,
          totalEnCents: true,
          lignes: {
            select: { nomProduit: true, formatProduit: true, quantite: true, prixUnitaireEnCents: true, rabaisEnCents: true },
          },
        },
      });
      return { commande, sessionsAExpirer };
    });

    revalidatePath("/panier");
    revalidatePath("/produits");

    // 8. Sessions Stripe des commandes annulées à l'étape 2 : expirées pour qu'elles ne puissent
    //    plus être payées. Hors de la transaction (appel réseau); une erreur est seulement
    //    journalisée (ex. session déjà expirée). Dernier filet : un paiement reçu pour une commande
    //    ANNULEE est traité par le webhook (#63).
    await expirerSessionsCheckout(sessionsAExpirer);

    // 9. Session Stripe Checkout (#60), hors de la transaction (appel réseau). Si Stripe refuse,
    //    la commande est annulée et le stock remis tout de suite, sans attendre les 30 minutes.
    let urlPaiement: string;
    try {
      urlPaiement = await creerSessionCheckout({
        commande,
        utilisateur: session.utilisateur,
        origine: await origineDuSite(),
      });
    } catch (erreur) {
      console.error(`Session Stripe de la commande ${commande.id} impossible :`, erreur);
      await prisma.$transaction((tx) => libererReservation(tx, commande.id));
      return { ok: false, message: "Le paiement n'a pas pu être préparé. Veuillez réessayer." };
    }

    return {
      ok: true,
      commandeId: commande.id,
      numero: commande.numero,
      urlPaiement,
      message: `Commande n° ${commande.numero} créée : redirection vers la page de paiement…`,
    };
  } catch (erreur) {
    if (erreur instanceof RefusCommande) return { ok: false, message: erreur.message };
    console.error("Création de la commande impossible :", erreur);
    return { ok: false, message: "La commande n'a pas pu être créée. Veuillez réessayer." };
  }
}

// Code promo du panier, revalidé dans la transaction de creerCommande (étape 6). null : aucun code.
// Un code qui n'est plus valide refuse la commande avec son message : le client le retire du panier
// (« Retirer le code ») et paie sans rabais, plutôt que de payer un autre montant que celui affiché.
async function codePromoValide(
  tx: Prisma.TransactionClient,
  utilisateurId: string,
  estAmi: boolean,
  maintenant: Date,
): Promise<{ id: string; pourcentage: number } | null> {
  const panier = await tx.panier.findUnique({ where: { utilisateurId }, select: { codePromoId: true } });
  if (!panier?.codePromoId) return null;

  await tx.$queryRaw`SELECT id FROM "CodePromo" WHERE id = ${panier.codePromoId} FOR UPDATE`;
  const code = await tx.codePromo.findUnique({ where: { id: panier.codePromoId } });
  const enCours = code ? await utilisationsEnCours(tx, code.id, utilisateurId, maintenant) : 0;
  const resultat = verifierCodePromo(code, { estAmi, maintenant, enCours });
  if (!resultat.succes || !code) {
    const message = resultat.succes ? MESSAGE_CODE_INVALIDE : resultat.message;
    throw new RefusCommande(`${message} Retirez le code promo de votre panier pour continuer.`);
  }
  return { id: code.id, pourcentage: resultat.pourcentage };
}
