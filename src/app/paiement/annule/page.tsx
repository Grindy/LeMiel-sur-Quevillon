import type { Metadata } from "next";
import Link from "next/link";
import PageRetour from "../PageRetour";
import { formaterHeure } from "@/lib/format";
import { etatPaiementNonFinalise } from "@/lib/services/checkout";
import { obtenirSession } from "@/lib/session";
import { schemaRetourAnnule } from "@/lib/validation/paiement";

export const metadata: Metadata = {
  title: "Paiement non finalisé | LeMiel-sur-Quévillon",
};

type AnnuleProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

// Retour par le lien de Stripe (cancel_url) : carte refusée (#68) ou simple abandon. Stripe garde le
// client sur sa page après un refus : la dernière erreur de paiement de la session distingue les deux.
export default async function PaiementAnnule({ searchParams }: AnnuleProps) {
  const parametres = schemaRetourAnnule.safeParse(await searchParams);
  const session = await obtenirSession();
  const etat =
    parametres.success && session
      ? await etatPaiementNonFinalise(session.utilisateur.id, parametres.data.commande)
      : null;

  // Commande payée depuis (ex. autre onglet) : ne pas annoncer un paiement non finalisé
  if (parametres.success && etat?.statut === "PAYEE") {
    const numero = parametres.data.commande;
    return (
      <PageRetour titre={`Commande n° ${numero}`} type="succes">
        <p>Le paiement de cette commande a déjà été reçu.</p>
        <Link href={`/compte/commandes/${numero}`} className="btn-action">
          Voir ma commande
        </Link>
      </PageRetour>
    );
  }

  // Payée puis remboursée (stock insuffisant après l'annulation, RM-01, ou remboursement par un
  // bénévole, RM-04) : même message que /paiement/succes, pas une page de réussite (revue #188)
  if (parametres.success && etat?.statut === "REMBOURSEE") {
    return (
      <PageRetour titre="Commande remboursée" type="erreur">
        <p>Le montant de la commande n° {parametres.data.commande} vous est remboursé au complet.</p>
        <Link href="/panier" className="btn-action">
          Retour au panier
        </Link>
      </PageRetour>
    );
  }

  // Réservée seulement si l'heure de fin n'est pas passée : checkout.session.expired peut arriver
  // quelques minutes plus tard, donc la commande peut être encore EN_ATTENTE après expireLe.
  const reserve = etat?.statut === "EN_ATTENTE" && etat.expireLe > new Date();

  // Paramètre invalide, invité ou commande d'un autre client (RM-08) : rien à dire de la réservation
  let reservation = "Vous pouvez reprendre le paiement à partir de votre panier.";
  if (reserve) {
    reservation = `Le contenu de votre panier est réservé jusqu'à ${formaterHeure(etat.expireLe)} (heure de Montréal).`;
  } else if (etat) {
    reservation = "La réservation de vos produits est terminée, mais ils sont encore dans votre panier.";
  }

  return (
    <PageRetour titre={etat?.refus ? "Carte refusée" : "Paiement abandonné"} type="erreur">
      <p>{etat?.refus ?? "Votre paiement n'a pas été finalisé."}</p>
      <p>{reservation}</p>
      <Link href="/panier" className="btn-action">
        Retour au panier
      </Link>
    </PageRetour>
  );
}
