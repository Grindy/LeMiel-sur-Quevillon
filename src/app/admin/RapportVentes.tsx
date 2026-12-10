import { formaterPrix } from "@/lib/format";
import type { AbonnementsAnnee, EtatSeuil, Rapport } from "@/lib/rapport";

type RapportVentesProps = {
  annee: number;
  enCours: boolean; // année en cours : le seuil s'applique encore aux prochaines ventes
  rapport: Rapport;
  abonnements: AbonnementsAnnee;
  seuil: EtatSeuil;
};

// Rapport annuel des ventes de /admin : produits vendus (US-16, #87), paiements d'abonnement et
// ventes comptées pour le seuil de taxes (RM-17, #111).
export default function RapportVentes({ annee, enCours, rapport, abonnements, seuil }: RapportVentesProps) {
  return (
    <>
      <TableauProduits annee={annee} rapport={rapport} />
      <TableauAbonnements annee={annee} abonnements={abonnements} />
      <EncadreSeuil annee={annee} enCours={enCours} seuil={seuil} />
    </>
  );
}

// Tableau des produits : une ligne par produit (et par prix unitaire), puis la ligne des totaux. La
// colonne Rabais n'apparaît que si un code promo a été utilisé (US-19).
function TableauProduits({ annee, rapport }: { annee: number; rapport: Rapport }) {
  const { lignes, totaux } = rapport;
  if (lignes.length === 0) {
    return <p>Aucune commande payée en {annee}.</p>;
  }
  const avecRabais = totaux.rabaisEnCents > 0;

  return (
    <div className="tableau-defilant">
      <table className="tableau tableau-rapport">
        <caption>Ventes payées du 1er janvier au 31 décembre {annee}</caption>
        <thead>
          <tr>
            <th scope="col">Produit</th>
            <th scope="col">Format</th>
            <th scope="col" className="nombre">Vendus</th>
            <th scope="col" className="nombre">Prix unitaire</th>
            <th scope="col" className="nombre">Total brut</th>
            {avecRabais && <th scope="col" className="nombre">Rabais</th>}
            <th scope="col" className="nombre">TPS</th>
            <th scope="col" className="nombre">TVQ</th>
          </tr>
        </thead>
        <tbody>
          {lignes.map((l) => (
            <tr key={l.cle}>
              <td>{l.nomProduit}</td>
              <td>{l.formatProduit}</td>
              <td className="nombre">{l.quantite}</td>
              <td className="nombre">{formaterPrix(l.prixUnitaireEnCents)}</td>
              <td className="nombre">{formaterPrix(l.brutEnCents)}</td>
              {avecRabais && <td className="nombre">{formaterRabais(l.rabaisEnCents)}</td>}
              <td className="nombre">{formaterPrix(l.tpsEnCents)}</td>
              <td className="nombre">{formaterPrix(l.tvqEnCents)}</td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <th scope="row" colSpan={2}>
              Total {annee}
            </th>
            <td className="nombre">{totaux.quantite}</td>
            <td />
            <td className="nombre">{formaterPrix(totaux.brutEnCents)}</td>
            {avecRabais && <td className="nombre">{formaterRabais(totaux.rabaisEnCents)}</td>}
            <td className="nombre">{formaterPrix(totaux.tpsEnCents)}</td>
            <td className="nombre">{formaterPrix(totaux.tvqEnCents)}</td>
          </tr>
        </tfoot>
      </table>
    </div>
  );
}

// Paiements d'abonnement « Amis du Rûcher » de l'année (table PaiementAbonnement), avant taxes
function TableauAbonnements({ annee, abonnements }: { annee: number; abonnements: AbonnementsAnnee }) {
  if (abonnements.nombrePaiements === 0) {
    return <p>Aucun paiement d&apos;abonnement « Amis du Rûcher » en {annee}.</p>;
  }
  return (
    <div className="tableau-defilant">
      <table className="tableau tableau-rapport">
        <caption>Abonnements « Amis du Rûcher » payés en {annee}</caption>
        <thead>
          <tr>
            <th scope="col">Abonnement</th>
            <th scope="col" className="nombre">Paiements</th>
            <th scope="col" className="nombre">Montant avant taxes</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>Amis du Rûcher (mensuel)</td>
            <td className="nombre">{abonnements.nombrePaiements}</td>
            <td className="nombre">{formaterPrix(abonnements.montantEnCents)}</td>
          </tr>
        </tbody>
      </table>
    </div>
  );
}

// Ventes comptées pour le seuil de taxes (RM-17) : commandes payées (après rabais) et abonnements,
// avant taxes, comme ventesBrutesAnnee. Pour l'année en cours, dit si les taxes sont perçues.
function EncadreSeuil({ annee, enCours, seuil }: { annee: number; enCours: boolean; seuil: EtatSeuil }) {
  let etat: string;
  if (enCours) {
    etat = seuil.depasse
      ? "Seuil dépassé : la TPS et la TVQ sont perçues sur les produits taxables et les nouveaux abonnements."
      : `Taxes non perçues : il reste ${formaterPrix(seuil.resteEnCents)} avant le seuil. La commande qui le dépassera sera taxée.`;
  } else {
    etat = seuil.depasse ? `Seuil dépassé en ${annee}.` : `Seuil non atteint en ${annee}.`;
  }
  return (
    <div className="encadre-seuil">
      <h3>Seuil de taxes</h3>
      <p>
        Ventes de {annee} comptées pour le seuil (commandes payées après rabais et abonnements, avant taxes) :{" "}
        <strong>{formaterPrix(seuil.ventesEnCents)}</strong> sur {formaterPrix(seuil.seuilEnCents)}.
      </p>
      <p>
        <strong>{etat}</strong>
      </p>
    </div>
  );
}

// Rabais affiché en négatif; 0 reste « 0,00 $ » (formaterPrix(-0) donnerait « -0,00 $ »)
function formaterRabais(rabaisEnCents: number) {
  return formaterPrix(rabaisEnCents ? -rabaisEnCents : 0);
}
