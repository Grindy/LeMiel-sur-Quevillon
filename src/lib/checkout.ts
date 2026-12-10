// Données de la session Stripe Checkout d'une commande (US-02, #60).
// Module PUR (pas de « server-only », pas d'appel à Stripe ni à la BD) : testé par Vitest et
// utilisé par la server action creerCommande (src/lib/actions/commande.ts).
//
// Les montants viennent TOUJOURS de la copie de la commande en BD (RM-07, RM-12), jamais du
// navigateur : Stripe reçoit exactement le total calculé par construireCommande().

import type { Commande, LigneCommande } from "@prisma/client";

// Stripe exige qu'une session Checkout expire entre 30 minutes et 24 heures après sa création.
// On demande 30 minutes (RM-02) plus une marge d'une minute : l'horloge de notre serveur et celle de
// Stripe peuvent différer de quelques secondes, et Stripe refuse une session qui expire trop tôt.
export const DUREE_SESSION_CHECKOUT_S = 30 * 60 + 60;

// Montant minimal d'un paiement par carte chez Stripe pour le dollar canadien (0,50 $) : une session
// Checkout en mode payment sous ce total est refusée par Stripe (revue #164). Un code promo de 100 %
// ou un gros rabais sur un petit panier y mène : la commande est refusée avant d'être créée, avec un
// message, au lieu d'une erreur générale de Stripe.
export const MONTANT_MINIMUM_CHECKOUT_CENTS = 50;
export const MESSAGE_MONTANT_MINIMUM =
  "Le paiement en ligne exige un total d'au moins 0,50 $. Ajoutez des produits ou retirez le code promo.";

export function sousMontantMinimum(totalEnCents: number): boolean {
  return totalEnCents < MONTANT_MINIMUM_CHECKOUT_CENTS;
}

export type LigneCheckout = {
  quantity: number;
  price_data: {
    currency: "cad";
    unit_amount: number; // en cents
    product_data: { name: string; description?: string };
  };
};

type CommandeACheckout = Pick<Commande, "tpsEnCents" | "tvqEnCents" | "totalEnCents"> & {
  lignes: Pick<
    LigneCommande,
    "nomProduit" | "formatProduit" | "quantite" | "prixUnitaireEnCents" | "rabaisEnCents"
  >[];
};

// Lignes affichées sur la page de paiement de Stripe, à partir de la copie de la commande :
// - une ligne par produit, avec la quantité et le prix unitaire copiés à l'achat;
// - une ligne avec rabais (code promo, #101) est envoyée en quantité 1 au montant après rabais :
//   le rabais arrondi au cent ne se divise pas toujours également entre les exemplaires;
// - TPS et TVQ en lignes séparées quand elles ne valent pas 0 (seuil de 30 000 $, RM-17).
// La somme est vérifiée : si elle diffère du total de la commande, rien n'est envoyé à Stripe.
export function lignesCheckout(commande: CommandeACheckout): LigneCheckout[] {
  const lignes: LigneCheckout[] = commande.lignes.map((ligne) =>
    ligne.rabaisEnCents === 0
      ? article(ligne.nomProduit, ligne.formatProduit, ligne.prixUnitaireEnCents, ligne.quantite)
      : article(
          `${ligne.nomProduit} × ${ligne.quantite}`,
          `${ligne.formatProduit}, rabais de ${(ligne.rabaisEnCents / 100).toFixed(2).replace(".", ",")} $ inclus`,
          ligne.prixUnitaireEnCents * ligne.quantite - ligne.rabaisEnCents,
          1,
        ),
  );
  if (commande.tpsEnCents > 0) lignes.push(article("TPS (5 %)", undefined, commande.tpsEnCents, 1));
  if (commande.tvqEnCents > 0) lignes.push(article("TVQ (9,975 %)", undefined, commande.tvqEnCents, 1));

  const somme = lignes.reduce((total, l) => total + l.price_data.unit_amount * l.quantity, 0);
  if (somme !== commande.totalEnCents) {
    throw new Error(
      `Montant Stripe (${somme} ¢) différent du total de la commande (${commande.totalEnCents} ¢) : session non créée.`,
    );
  }
  return lignes;
}

function article(nom: string, description: string | undefined, montantEnCents: number, quantite: number): LigneCheckout {
  return {
    quantity: quantite,
    price_data: {
      currency: "cad",
      unit_amount: montantEnCents,
      product_data: description ? { name: nom, description } : { name: nom },
    },
  };
}

// expires_at de Stripe (secondes depuis 1970), calculé à partir de maintenant
export function expirationSessionCheckout(maintenant: Date = new Date()): number {
  return Math.ceil(maintenant.getTime() / 1000) + DUREE_SESSION_CHECKOUT_S;
}

// Adresses de retour sur notre site. {CHECKOUT_SESSION_ID} est remplacé par Stripe : la page de
// confirmation retrouve la commande payée (#65). Au retour sans paiement, le numéro de la commande
// permet d'afficher l'heure de fin de réservation et, si la carte a été refusée, le motif (#68).
export function adressesRetourCheckout(
  origine: string,
  numeroCommande: number,
): { success_url: string; cancel_url: string } {
  const base = origine.replace(/\/+$/, "");
  return {
    success_url: `${base}/panier?paiement=succes&session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${base}/panier?paiement=abandon&commande=${numeroCommande}`,
  };
}
