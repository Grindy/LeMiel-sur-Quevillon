import { formaterPrix } from "@/lib/format";
import type { Rapport } from "@/lib/rapport";

// Tableau du rapport annuel des ventes (US-16, #87) : une ligne par produit (et par prix unitaire),
// puis la ligne des totaux. La colonne Rabais n'apparaît que si un code promo a été utilisé (US-19).
export default function RapportVentes({ annee, rapport }: { annee: number; rapport: Rapport }) {
  const { lignes, totaux } = rapport;
  if (lignes.length === 0) {
    return <p>Aucune vente payée en {annee}.</p>;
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

// Rabais affiché en négatif; 0 reste « 0,00 $ » (formaterPrix(-0) donnerait « -0,00 $ »)
function formaterRabais(rabaisEnCents: number) {
  return formaterPrix(rabaisEnCents ? -rabaisEnCents : 0);
}
