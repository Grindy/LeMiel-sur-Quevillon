import type { Metadata } from "next";
import Link from "next/link";
import { SignOutButton } from "@clerk/nextjs";
import { redirect } from "next/navigation";
import Banniere from "../components/Banniere";
import BoutonPortail from "../components/BoutonPortail";
import GestionAdresses from "./GestionAdresses";
import InfosPersonnelles from "./InfosPersonnelles";
import PreferenceCommunications from "./PreferenceCommunications";
import SupprimerCompte from "./SupprimerCompte";
import { obtenirSession } from "@/lib/session";
import { listerAdresses } from "@/lib/services/adresses";
import { listerCommandes } from "@/lib/services/commandes";
import { obtenirPlanAmis } from "@/lib/services/plans";
import { formaterDate, formaterPrix, libelleStatutCommande } from "@/lib/format";
import { MESSAGE_PAIEMENT_A_REGLER } from "@/lib/portail";

export const metadata: Metadata = {
  title: "Mon compte | LeMiel-sur-Quévillon",
};

export default async function Compte() {
  const session = await obtenirSession();
  // Page réservée aux utilisateurs connectés (#91)
  if (!session) redirect("/connexion");

  const { utilisateur, estAbonne, abonnementAGerer } = session;
  const [adresses, commandes, plan] = await Promise.all([
    listerAdresses(utilisateur.id),
    listerCommandes(utilisateur.id),
    obtenirPlanAmis(),
  ]);

  return (
    <div className="accueil">
      <Banniere src="/images/compte-banniere.jpg" alt="Image d'apiculteurs autour de ruches" />

      <div className="accueil-sections">
        <p className="texte-centre">
          Bonjour {utilisateur.prenom}! Cette page vous permet de gérer les informations
          enregistrées dans votre compte.
        </p>

        {/* Informations personnelles (US-26) : affichage et modification (#92) */}
        <section className="accueil-section">
          <h2 className="accueil-titre">Vos informations</h2>
          <InfosPersonnelles
            infos={{
              prenom: utilisateur.prenom,
              nom: utilisateur.nom,
              courriel: utilisateur.courriel,
              telephone: utilisateur.telephone,
            }}
          />
        </section>

        <section className="accueil-section">
          <h2 className="accueil-titre">Vos adresses</h2>
          <GestionAdresses adresses={adresses} />
        </section>

        <section className="accueil-section">
          <h2 className="accueil-titre">Historique des commandes</h2>
          <div className="accueil-boite">
            {commandes.length === 0 ? (
              <p>
                Vous n&apos;avez pas encore passé de commande.{" "}
                <Link href="/produits">Découvrir nos produits</Link>
              </p>
            ) : (
              <div className="tableau-defilant">
                <table className="tableau">
                  <thead>
                    <tr>
                      <th scope="col">Date</th>
                      <th scope="col">Commande</th>
                      <th scope="col" className="nombre">Produits</th>
                      <th scope="col">Statut</th>
                      <th scope="col" className="nombre">Total</th>
                    </tr>
                  </thead>
                  <tbody>
                    {/* Toutes les commandes, de la plus récente à la plus ancienne (US-27, #93) */}
                    {commandes.map((c) => (
                      <tr key={c.id}>
                        <td>{formaterDate(c.creeLe)}</td>
                        <td>
                          {/* Détail de la commande (US-27, #94) */}
                          <Link href={`/compte/commandes/${c.numero}`}>#{c.numero}</Link>
                        </td>
                        <td className="nombre">{c.nombreProduits}</td>
                        <td>{libelleStatutCommande(c.statut)}</td>
                        <td className="nombre">{formaterPrix(c.totalEnCents)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </section>

        {/* État de l'abonnement (US-26) : un Ami du Rûcher gère son abonnement (portail client de
            Stripe, #81); les autres sont invités à le devenir */}
        <section>
          <div className="bloc-ambre bloc-abonne">
            {estAbonne ? (
              <>
                <div>
                  <p>
                    LeMiel-sur-Quévillon est très heureuse de vous compter parmi ses bienfaiteurs
                    via le programme des Amis du Rûcher.
                  </p>
                  <p>Votre support nous est très précieux et nous vous en remercions infiniment!</p>
                </div>
                <BoutonPortail pageRetour="/compte" />
              </>
            ) : abonnementAGerer ? (
              // En retard après la grâce ou impayé : la carte doit être changée (revue #159)
              <>
                <div>
                  <p>{MESSAGE_PAIEMENT_A_REGLER}</p>
                </div>
                <BoutonPortail pageRetour="/compte" />
              </>
            ) : (
              <>
                <div>
                  <p>
                    Vous n&apos;êtes pas encore un Ami du Rûcher.{" "}
                    {plan && `Pour ${formaterPrix(plan.prixEnCents)} par mois avant taxes, soutenez`}
                    {!plan && "Soutenez"} l&apos;apiculture dans le Nord-du-Québec et recevez nos
                    nouvelles et offres exclusives.
                  </p>
                </div>
                <Link href="/amis-du-rucher" className="btn-action">
                  Devenir un Ami du Rûcher
                </Link>
              </>
            )}
          </div>
        </section>

        {/* Communications des Amis du Rûcher (US-18, #98) : lien au bas de chaque courriel */}
        {(estAbonne || abonnementAGerer) && (
          <section className="accueil-section" id="communications">
            <h2 className="accueil-titre">Communications des Amis du Rûcher</h2>
            <PreferenceCommunications recoit={utilisateur.recoitCommunications} />
          </section>
        )}

        {/* Suppression des données personnelles (US-28, Loi 25) : avertissement et confirmation (#97) */}
        <section className="accueil-section">
          <h2 className="accueil-titre">Vos données personnelles</h2>
          {/* Abonnement encore ouvert chez Stripe, même en retard après la grâce ou impayé (revue
              #160) : il sera annulé, donc la personne doit en être prévenue */}
          <SupprimerCompte abonne={estAbonne || abonnementAGerer} />
        </section>

        {/* Ferme la session Clerk et revient à l'accueil */}
        <div className="texte-centre">
          <SignOutButton redirectUrl="/">
            <button type="button" className="btn-action">
              Me déconnecter
            </button>
          </SignOutButton>
        </div>
      </div>
    </div>
  );
}
