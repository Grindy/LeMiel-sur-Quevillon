import type { Metadata } from "next";
import Form from "next/form";
import Banniere from "../components/Banniere";
import BoiteMessages from "../components/BoiteMessages";
import CodesPromo from "./CodesPromo";
import CommunicationAmis from "./CommunicationAmis";
import CourrielsNonEnvoyes from "./CourrielsNonEnvoyes";
import NavAdmin from "./NavAdmin";
import RapportVentes from "./RapportVentes";
import TableauDeBord from "./TableauDeBord";
import { etatSeuil, validerAnneeRapport } from "@/lib/rapport";
import { exigerAdministrateur } from "@/lib/session";
import { listerCodesPromo } from "@/lib/services/codes-promo";
import { listerCodesProposables, listerDestinataires } from "@/lib/services/communications";
import { listerCourrielsNonEnvoyes } from "@/lib/services/courriels-commande";
import { listerProduitsAdmin } from "@/lib/services/produits";
import { abonnementsAnnee, rapportVentesAnnee, ventesBrutesAnnee } from "@/lib/services/ventes";
import { anneeCivile, lireSeuilTaxes } from "@/lib/taxes";

export const metadata: Metadata = {
  title: "Administration | LeMiel-sur-Quévillon",
};

type AdminProps = {
  // Année du rapport des ventes, choisie dans « Rapport pour l'année » (US-16, #87)
  searchParams: Promise<{ annee?: string | string[] }>;
};

export default async function Admin({ searchParams }: AdminProps) {
  // Réservé aux administrateurs (RM-08, #42) : un invité va à /connexion, un client à l'accueil.
  // Vérifié dans la page et dans chaque action (pas dans un layout, qui n'est pas réévalué à chaque
  // navigation et ne protège pas les server actions).
  await exigerAdministrateur();

  // L'année est dans l'adresse (/admin?annee=2026) : le rapport se partage et survit au
  // rechargement. Sans année choisie, on affiche l'année en cours (heure du Québec).
  const maintenant = new Date();
  const anneeCourante = anneeCivile(maintenant);
  const { annee: parametre } = await searchParams;
  const saisie = typeof parametre === "string" ? parametre : undefined;
  const validation = validerAnneeRapport(saisie ?? String(anneeCourante), anneeCourante);

  const [produits, rapport, abonnements, ventesSeuil, courrielsNonEnvoyes, codesPromo, destinataires, codesProposables] =
    await Promise.all([
    listerProduitsAdmin(),
    validation.ok ? rapportVentesAnnee(validation.annee) : null,
    validation.ok ? abonnementsAnnee(validation.annee) : null,
    // Même total que celui du calcul des taxes du panier et de la commande (RM-17, #111)
    validation.ok ? ventesBrutesAnnee(validation.annee) : null,
    listerCourrielsNonEnvoyes(),
    listerCodesPromo(),
    listerDestinataires(maintenant),
    listerCodesProposables(maintenant),
  ]);

  return (
    <div className="accueil">
      <Banniere src="/produits-banniere.jpg" alt="Les produits de LeMiel-sur-Quévillon" />

      <div className="accueil-sections">
        {/* Menu vers la liste des commandes (#179) */}
        <NavAdmin active="tableau" />

        {/* En premier : une commande sans copie au livreur ne sera pas livrée (#154) */}
        <CourrielsNonEnvoyes commandes={courrielsNonEnvoyes} />
        <TableauDeBord produits={produits} />

        <CodesPromo codes={codesPromo} maintenant={maintenant} />

        {/* US-18 (#98) : courriel aux Amis du Rûcher, avec un code promo réservé aux Amis facultatif */}
        <CommunicationAmis
          destinataires={destinataires.length}
          codes={codesProposables.map(({ id, code, pourcentage, expireLe }) => ({ id, code, pourcentage, expireLe }))}
        />

        <section className="accueil-section" id="rapport">
          <h2 className="accueil-titre">Rapport des ventes</h2>
          {/* Formulaire GET : l'année s'ajoute à l'adresse; scroll={false} garde la position. Pas de
              min/max sur le champ : la page affiche elle-même les messages du cahier (année future,
              année avant 2026). */}
          <Form action="/admin" scroll={false} className="formulaire-rapport">
            <label className="champ champ-en-ligne">
              Rapport pour l&apos;année :
              {/* key : le champ est recréé à chaque année, sinon un retour arrière du navigateur
                  garderait la dernière valeur saisie (defaultValue n'est pas réappliqué) */}
              <input
                key={saisie ?? anneeCourante}
                name="annee"
                type="number"
                defaultValue={saisie ?? anneeCourante}
                required
              />
            </label>
            <button type="submit" className="btn-action">
              Produire le rapport
            </button>
            {!validation.ok && <BoiteMessages etat={{ ok: false, message: validation.message }} />}
          </Form>
          <div className="accueil-boite zone-rapport">
            {validation.ok && rapport && abonnements && ventesSeuil !== null ? (
              <RapportVentes
                annee={validation.annee}
                enCours={validation.annee === anneeCourante}
                rapport={rapport}
                abonnements={abonnements}
                seuil={etatSeuil(ventesSeuil, lireSeuilTaxes())}
              />
            ) : (
              <p>Choisissez une année pour afficher le rapport des ventes.</p>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
