import type { Metadata } from "next";
import Link from "next/link";
import PageRetour from "../PageRetour";
import ActualiserConfirmation from "./ActualiserConfirmation";
import { formaterPrix } from "@/lib/format";
import { obtenirCommandeDeSession } from "@/lib/services/commandes";
import { obtenirSession } from "@/lib/session";
import { schemaRetourSucces } from "@/lib/validation/paiement";

export const metadata: Metadata = {
  title: "Confirmation du paiement | LeMiel-sur-Quévillon",
};

type SuccesProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

// Retour de Stripe après un paiement (#65, #182). Cette page ne fait que LIRE l'état de la commande :
// seul le webhook signé la marque payée (RM-15). Elle peut s'afficher avant son arrivée.
export default async function PaiementSucces({ searchParams }: SuccesProps) {
  const parametres = schemaRetourSucces.safeParse(await searchParams);
  if (!parametres.success) return <Introuvable />;
  const sessionStripe = parametres.data.session_id;

  const session = await obtenirSession();
  if (!session) {
    const retour = encodeURIComponent(`/paiement/succes?session_id=${sessionStripe}`);
    return (
      <PageRetour titre="Confirmation du paiement" type="attente">
        <p>Connectez-vous pour voir l&apos;état de votre commande.</p>
        <Link href={`/connexion?redirect_url=${retour}`} className="btn-action">
          Connexion
        </Link>
      </PageRetour>
    );
  }

  const commande = await obtenirCommandeDeSession(session.utilisateur.id, sessionStripe);
  if (!commande) return <Introuvable />;

  const { prenom, courriel } = session.utilisateur;
  const detail = (
    <>
      <p>
        Commande n° {commande.numero} · {formaterPrix(commande.totalEnCents)}
      </p>
      <ul className="popup-liste">
        {commande.lignes.map((l) => (
          <li key={l.id}>
            {l.quantite} × {l.nomProduit} ({l.formatProduit})
          </li>
        ))}
      </ul>
    </>
  );

  switch (commande.statut) {
    case "PAYEE":
      return (
        <PageRetour titre={`Merci de votre commande${prenom ? ` ${prenom}` : ""}!`} type="succes">
          <p role="status">
            <strong>Votre commande est confirmée.</strong>
          </p>
          {detail}
          <p>Votre reçu est envoyé par courriel à l&apos;adresse {courriel}.</p>
          <Link href={`/compte/commandes/${commande.numero}`} className="btn-action">
            Voir ma commande
          </Link>
        </PageRetour>
      );

    case "REMBOURSEE":
      // Payée après son annulation, sans assez de stock (RM-01), ou remboursée plus tard (RM-04)
      return (
        <PageRetour titre="Commande remboursée" type="erreur">
          {detail}
          <p>Le montant de cette commande vous est remboursé au complet.</p>
          <LienPanier />
        </PageRetour>
      );

    case "EN_ATTENTE":
      return (
        <PageRetour titre="Paiement en attente de confirmation" type="attente">
          <p role="status">
            <strong>Votre commande est en attente de confirmation.</strong> Cette page se met à jour dès que
            Stripe confirme votre paiement.
          </p>
          {detail}
          <p>Le reçu sera envoyé à l&apos;adresse {courriel}.</p>
          <ActualiserConfirmation />
        </PageRetour>
      );

    case "ANNULEE":
      // 2e « Payer » ou session expirée. Si elle a quand même été payée, le webhook la confirme
      // (stock réservé de nouveau) ou la rembourse (#63).
      return (
        <PageRetour titre="Commande annulée" type="erreur">
          <p role="status">
            Cette commande a été annulée avant la confirmation du paiement. Si vous avez payé, elle sera
            confirmée ou remboursée automatiquement dans quelques instants.
          </p>
          {detail}
          <ActualiserConfirmation />
          <LienPanier />
        </PageRetour>
      );
  }
}

// Paramètre invalide, session inconnue ou commande d'un autre client : même message (RM-08)
function Introuvable() {
  return (
    <PageRetour titre="Paiement introuvable" type="erreur">
      <p>
        Aucune commande ne correspond à cette adresse. Vos commandes sont affichées dans{" "}
        <Link href="/compte">Mon compte</Link>.
      </p>
      <LienPanier />
    </PageRetour>
  );
}

function LienPanier() {
  return (
    <Link href="/panier" className="btn-action">
      Retour au panier
    </Link>
  );
}
