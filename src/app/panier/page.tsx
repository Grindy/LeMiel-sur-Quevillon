import type { Metadata } from "next";
import Link from "next/link";
import Banniere from "../components/Banniere";
import Popup from "../components/Popup";
import QuantitePanier from "./QuantitePanier";
import LivraisonEtPaiement from "./LivraisonEtPaiement";
import CodePromoPanier from "./CodePromoPanier";
import { codePromoDuPanier, pourcentageDuCode } from "@/lib/services/codes-promo";
import { obtenirSession } from "@/lib/session";
import { calculerRecapitulatif, obtenirPanier } from "@/lib/services/panier";
import { listerAdresses } from "@/lib/services/adresses";
import { obtenirCommandeDeSession } from "@/lib/services/commandes";
import { etatPaiementNonFinalise } from "@/lib/services/checkout";
import { MESSAGE_MONTANT_MINIMUM, sousMontantMinimum } from "@/lib/checkout";
import { formaterHeure, formaterPrix, libelleSaison, lireNumeroCommande } from "@/lib/format";
import { verifierQuantitePanier } from "@/lib/panier";

export const metadata: Metadata = {
  title: "Mon panier | LeMiel-sur-Quévillon",
};

type PanierProps = {
  // Retour de Stripe : ?paiement=succes&session_id=cs_… ou ?paiement=abandon&commande=12
  searchParams: Promise<{ paiement?: string; session_id?: string | string[]; commande?: string | string[] }>;
};

export default async function Panier({ searchParams }: PanierProps) {
  const { paiement, session_id, commande } = await searchParams;
  const sessionStripe = typeof session_id === "string" ? session_id : undefined;
  const numeroCommande = typeof commande === "string" ? lireNumeroCommande(commande) : null;
  const session = await obtenirSession();
  const lignes = await obtenirPanier(session?.utilisateur.id ?? null);
  // Code promo du panier, revérifié à chaque affichage (US-19) : un code devenu invalide ne donne
  // aucun rabais, et creerCommande le refusera aussi
  const codePanier = await codePromoDuPanier(session?.utilisateur.id ?? null, session?.estAbonne ?? false);
  const recap = await calculerRecapitulatif(lignes, { pourcentageRabais: pourcentageDuCode(codePanier) });
  const adresses = session ? await listerAdresses(session.utilisateur.id) : [];

  return (
    <div className="accueil">
      <Banniere src="/produits-banniere.jpg" alt="Les produits de LeMiel-sur-Quévillon" />

      <div className="accueil-sections">
        <div className="encadre-attention">
          <p className="encadre-attention-titre">!!! ATTENTION !!!</p>
          <p>
            Il nous est impossible pour le moment de traiter des commandes provenant de
            l&apos;extérieur de Lebel-sur-Quévillon. Pour que votre commande soit traitée, vous devez
            entrer une adresse valide de Lebel-sur-Quévillon. Votre commande vous sera alors livrée
            par un de nos bénévoles dans les <strong>deux jours ouvrables</strong>.
          </p>
        </div>

        <section className="accueil-section">
          <h2 className="accueil-titre">Votre panier</h2>

          <div className="accueil-boite">
            {lignes.length === 0 ? (
              <p>
                Votre panier est vide. <Link href="/produits">Voir nos produits</Link>
              </p>
            ) : (
              <>
                <div className="tableau-defilant">
                  <table className="tableau">
                    <thead>
                      <tr>
                        <th scope="col">Produit</th>
                        <th scope="col">Format</th>
                        <th scope="col">Qté</th>
                        <th scope="col">Saison</th>
                        <th scope="col">Année</th>
                        <th scope="col" className="nombre">Prix unit.</th>
                        <th scope="col" className="nombre">Prix</th>
                      </tr>
                    </thead>
                    <tbody>
                      {lignes.map(({ produit, quantite, reserve, stockDisponible }) => {
                        // Le stock a pu changer depuis l'ajout (achat d'un autre client, admin) : on
                        // l'indique ici; la création de la commande revérifie le stock (#59, RM-01)
                        // Les exemplaires réservés par sa commande en attente comptent (#59)
                        const verification = verifierQuantitePanier(produit, quantite, reserve);
                        return (
                          <tr key={produit.id}>
                            <td>
                              {produit.nom}
                              {!verification.succes && (
                                <p className="ligne-panier-alerte" role="alert">
                                  {verification.message}
                                </p>
                              )}
                            </td>
                            <td>{produit.format}</td>
                            <td>
                              <QuantitePanier
                                key={`${produit.id}-${quantite}`}
                                produitId={produit.id}
                                nomProduit={produit.nom}
                                quantite={quantite}
                                stock={stockDisponible}
                              />
                            </td>
                            <td>{libelleSaison(produit.saison)}</td>
                            <td>{produit.annee}</td>
                            <td className="nombre">{formaterPrix(produit.prixEnCents)}</td>
                            <td className="nombre">{formaterPrix(produit.prixEnCents * quantite)}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                <div className="panier-bas">
                  <CodePromoPanier connecte={session !== null} codePanier={codePanier} />

                  <dl className="recapitulatif">
                    <dt>Sous-total</dt>
                    <dd>{formaterPrix(recap.sousTotalEnCents)}</dd>
                    {/* Rabais du code promo, puis le montant avant taxes sur lequel elles sont calculées (US-19) */}
                    {recap.rabaisEnCents > 0 && (
                      <>
                        <dt>Rabais{codePanier && ` (code ${codePanier.code})`}</dt>
                        <dd>−{formaterPrix(recap.rabaisEnCents)}</dd>
                        <dt>Après rabais</dt>
                        <dd>{formaterPrix(recap.sousTotalEnCents - recap.rabaisEnCents)}</dd>
                      </>
                    )}
                    <dt>TPS</dt>
                    <dd>{formaterPrix(recap.tpsEnCents)}</dd>
                    <dt>TVQ</dt>
                    <dd>{formaterPrix(recap.tvqEnCents)}</dd>
                    <dt className="recapitulatif-total">TOTAL</dt>
                    <dd className="recapitulatif-total">{formaterPrix(recap.totalEnCents)}</dd>
                    {/* Sous le seuil de 30 000 $ de ventes annuelles, l'organisme ne perçoit pas les taxes (RM-17) */}
                    {!recap.percevoirTaxes && (
                      <dd className="recapitulatif-note">Aucune taxe n&apos;est perçue sur cette commande.</dd>
                    )}
                    {sousMontantMinimum(recap.totalEnCents) && (
                      <dd className="recapitulatif-note" role="alert">
                        {MESSAGE_MONTANT_MINIMUM}
                      </dd>
                    )}
                  </dl>
                </div>

                {session ? (
                  <LivraisonEtPaiement adresses={adresses} />
                ) : (
                  <div className="connexion-requise">
                    <p>Un compte est nécessaire pour acheter. Connectez-vous pour compléter la transaction.</p>
                    <div className="rangee-boutons">
                      {/* Après la connexion ou l'inscription, Clerk ramène au panier (US-24 critère 4) */}
                      <Link href="/inscription?redirect_url=/panier" className="btn-action">
                        Inscription
                      </Link>
                      <Link href="/connexion?redirect_url=/panier" className="btn-action">
                        Connexion
                      </Link>
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        </section>
      </div>

      {paiement && <PopupPaiement paiement={paiement} sessionStripe={sessionStripe} numeroCommande={numeroCommande} />}
    </div>
  );
}

// Popups des maquettes affichées au retour de Stripe (#65, #68, #64)
async function PopupPaiement({
  paiement,
  sessionStripe,
  numeroCommande,
}: {
  paiement: string;
  sessionStripe?: string;
  numeroCommande: number | null;
}) {
  if (paiement === "succes") {
    // Confirmation (maquette LMSQConfirmation, #65) : commande de la session Stripe du retour
    const session = await obtenirSession();
    const commande =
      session && sessionStripe ? await obtenirCommandeDeSession(session.utilisateur.id, sessionStripe) : null;
    // Commande annulée payée quand même, et remboursée faute de stock (#63, RM-01) : pas de reçu
    if (commande?.statut === "REMBOURSEE") {
      return (
        <Popup titre="Commande remboursée" type="erreur" fermerHref="/panier">
          <p>
            Commande #{commande.numero} : un produit n&apos;était plus en stock au moment de la confirmation de
            votre paiement. Le montant de {formaterPrix(commande.totalEnCents)} vous est remboursé au complet.
          </p>
        </Popup>
      );
    }
    // Le reçu n'est annoncé que pour une commande PAYEE. Le client peut revenir de Stripe avant le
    // webhook (#63) : commande encore EN_ATTENTE, ou ANNULEE (2e « Payer ») en attendant que le
    // webhook réserve de nouveau son stock ou la rembourse (revue #152).
    const enConfirmation = commande?.statut !== "PAYEE";
    return (
      <Popup titre={`Merci de votre commande${session ? ` ${session.utilisateur.prenom}` : ""}!`} type="succes" fermerHref="/">
        {commande && (
          <>
            <p>
              Commande #{commande.numero}
              <br />
              {formaterPrix(commande.totalEnCents)}
            </p>
            <ul className="popup-liste">
              {commande.lignes.map((l) => (
                <li key={l.id}>
                  {l.quantite} × {l.nomProduit} ({l.formatProduit})
                </li>
              ))}
            </ul>
          </>
        )}
        {session && (
          <p>
            {enConfirmation
              ? "Votre paiement est en cours de confirmation. Le reçu sera envoyé par courriel à l'adresse :"
              : "Reçu envoyé par courriel à l'adresse :"}
            <br />
            {session.utilisateur.courriel}
          </p>
        )}
      </Popup>
    );
  }

  if (paiement === "abandon") {
    // Retour par le lien de Stripe (cancel_url) : carte refusée (#68, maquette LMSQRefus) ou simple
    // abandon (maquette LMSQAbandon). Stripe garde le client sur sa page après un refus : c'est la
    // dernière erreur de paiement de la session qui distingue les deux cas.
    const session = await obtenirSession();
    const etat = session && numeroCommande ? await etatPaiementNonFinalise(session.utilisateur.id, numeroCommande) : null;
    // Réservée seulement si l'heure de fin n'est pas passée : Stripe peut envoyer
    // checkout.session.expired quelques minutes après l'expiration (et jamais en local sans
    // npm run stripe:ecouter), donc la commande peut encore être EN_ATTENTE après expireLe.
    const reserve = etat?.statut === "EN_ATTENTE" && etat.expireLe > new Date();

    if (etat?.refus) {
      return (
        <Popup titre="Carte refusée" type="erreur" fermerHref="/panier">
          <p>{etat.refus}</p>
          {reserve && (
            <p>Le contenu de votre panier est réservé jusqu&apos;à {formaterHeure(etat.expireLe)}.</p>
          )}
        </Popup>
      );
    }
    return (
      <Popup titre="Paiement abandonné" type="erreur" fermerHref="/panier">
        <p>
          Votre paiement n&apos;a pas été finalisé.{" "}
          {reserve
            ? `Le contenu de votre panier est réservé jusqu'à ${formaterHeure(etat.expireLe)}.`
            : "Vous pouvez reprendre le paiement à partir de votre panier."}
        </p>
      </Popup>
    );
  }

  return null;
}
