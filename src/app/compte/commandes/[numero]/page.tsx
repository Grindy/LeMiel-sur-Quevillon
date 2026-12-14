import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import Banniere from "../../../components/Banniere";
import { obtenirSession } from "@/lib/session";
import { obtenirCommande } from "@/lib/services/commandes";
import {
  formaterDate,
  formaterPrix,
  libelleSaison,
  libelleStatutCommande,
  lireNumeroCommande,
} from "@/lib/format";

export const metadata: Metadata = {
  title: "Détail de la commande | LeMiel-sur-Quévillon",
};

type DetailCommandeProps = {
  params: Promise<{ numero: string }>;
};

// Détail d'une commande (US-27, critères 3 et 5; #94). Tout vient de la copie faite à l'achat
// (LigneCommande, Commande.livraison*) : rien n'est relu dans Produit ni dans Adresse (RM-07).
export default async function DetailCommande({ params }: DetailCommandeProps) {
  const session = await obtenirSession();
  if (!session) redirect("/connexion");

  const numero = lireNumeroCommande((await params).numero);
  // Numéro invalide, inexistant ou commande d'un autre client : même page 404 (RM-08)
  const commande = numero === null ? null : await obtenirCommande(session.utilisateur.id, numero);
  if (!commande) notFound();

  return (
    <div className="accueil">
      <Banniere src="/images/abeilles-banniere.jpg" alt="Les abeilles de LeMiel-sur-Quévillon" />

      <div className="accueil-sections">
        <p>
          <Link href="/compte">← Retour à mon compte</Link>
        </p>

        <section className="accueil-section">
          <h2 className="accueil-titre">Commande n° {commande.numero}</h2>

          <div className="accueil-boite">
            <p>
              <strong>Date : </strong>
              {formaterDate(commande.creeLe)}
              {commande.payeeLe && <> (payée le {formaterDate(commande.payeeLe)})</>}
            </p>
            <p>
              <strong>Statut : </strong>
              {libelleStatutCommande(commande.statut)}
            </p>

            <div className="tableau-defilant">
              <table className="tableau">
                <thead>
                  <tr>
                    <th scope="col">Produit</th>
                    <th scope="col">Format</th>
                    <th scope="col">Saison</th>
                    <th scope="col">Année</th>
                    <th scope="col" className="nombre">Qté</th>
                    <th scope="col" className="nombre">Prix unit.</th>
                    <th scope="col" className="nombre">Prix</th>
                  </tr>
                </thead>
                <tbody>
                  {commande.lignes.map((ligne) => (
                    <tr key={ligne.id}>
                      <td>{ligne.nomProduit}</td>
                      <td>{ligne.formatProduit}</td>
                      <td>{libelleSaison(ligne.saison)}</td>
                      <td>{ligne.annee}</td>
                      <td className="nombre">{ligne.quantite}</td>
                      <td className="nombre">{formaterPrix(ligne.prixUnitaireEnCents)}</td>
                      <td className="nombre">{formaterPrix(ligne.prixUnitaireEnCents * ligne.quantite)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Montants enregistrés à l'achat (somme des lignes, RM-13), pas recalculés */}
            <dl className="recapitulatif">
              <dt>Sous-total</dt>
              <dd>{formaterPrix(commande.sousTotalEnCents)}</dd>
              {commande.rabaisEnCents > 0 && (
                <>
                  <dt>Rabais{commande.codePromo && ` (code ${commande.codePromo.code})`}</dt>
                  <dd>−{formaterPrix(commande.rabaisEnCents)}</dd>
                </>
              )}
              <dt>TPS</dt>
              <dd>{formaterPrix(commande.tpsEnCents)}</dd>
              <dt>TVQ</dt>
              <dd>{formaterPrix(commande.tvqEnCents)}</dd>
              <dt className="recapitulatif-total">TOTAL</dt>
              <dd className="recapitulatif-total">{formaterPrix(commande.totalEnCents)}</dd>
            </dl>
          </div>
        </section>

        <section className="accueil-section">
          <h2 className="accueil-titre">Adresse de livraison</h2>
          <div className="accueil-boite">
            <address>
              {commande.livraisonNom}
              <br />
              {commande.livraisonLigne1}
              {commande.livraisonLigne2 && (
                <>
                  <br />
                  {commande.livraisonLigne2}
                </>
              )}
              <br />
              {commande.livraisonVille}, Québec
              <br />
              {commande.livraisonCodePostal}
              {commande.livraisonTelephone && (
                <>
                  <br />
                  {commande.livraisonTelephone}
                </>
              )}
            </address>
          </div>
        </section>
      </div>
    </div>
  );
}
