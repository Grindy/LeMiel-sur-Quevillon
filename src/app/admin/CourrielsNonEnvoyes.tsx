import Formulaire from "../components/Formulaire";
import { renvoyerCourrielsCommande } from "@/lib/actions/admin";
import { formaterDate, formaterHeure } from "@/lib/format";
import type { CommandeCourrielsNonEnvoyes } from "@/lib/services/courriels-commande";

// « Courriels non envoyés » (#154) : commandes payées dont le reçu ou la copie au bénévole livreur n'a
// pas pu partir après le paiement (panne de Resend, variable manquante). Affichée seulement s'il y en
// a : sans la copie, le bénévole ne sait pas qu'il doit livrer.
export default function CourrielsNonEnvoyes({ commandes }: { commandes: CommandeCourrielsNonEnvoyes[] }) {
  if (commandes.length === 0) return null;

  return (
    <section className="accueil-section" id="courriels">
      <h2 className="accueil-titre">Courriels non envoyés</h2>
      <div className="encadre-attention">
        <p>
          Ces commandes sont payées, mais un courriel n&apos;a pas pu être envoyé. Tant que la copie n&apos;est
          pas partie, le bénévole livreur ne sait pas qu&apos;il doit livrer.
        </p>
      </div>
      <div className="accueil-boite tableau-defilant">
        <table className="tableau">
          <thead>
            <tr>
              <th scope="col">Commande</th>
              <th scope="col">Payée le</th>
              <th scope="col">Client</th>
              <th scope="col">Reçu au client</th>
              <th scope="col">Copie au livreur</th>
              <th scope="col">
                <span className="visuellement-cache">Action</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {commandes.map((c) => (
              <tr key={c.id}>
                <td>n° {c.numero}</td>
                <td>{c.payeeLe && `${formaterDate(c.payeeLe)} à ${formaterHeure(c.payeeLe)}`}</td>
                <td>{c.livraisonNom}</td>
                <td>{c.recuEnvoyeLe ? "Envoyé" : c.utilisateur.anonymiseLe ? "Compte supprimé" : "Non envoyé"}</td>
                <td>{c.livraisonEnvoyeeLe ? "Envoyée" : "Non envoyée"}</td>
                <td>
                  <Formulaire action={renvoyerCourrielsCommande}>
                    <input type="hidden" name="commandeId" value={c.id} />
                    <button type="submit" className="btn-action">
                      Renvoyer
                    </button>
                  </Formulaire>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
