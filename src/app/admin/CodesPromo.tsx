import type { CodePromo } from "@prisma/client";
import Formulaire from "../components/Formulaire";
import { basculerCodePromo, creerCodePromo } from "@/lib/actions/admin";
import { formaterDate } from "@/lib/format";
import ErreurChamp from "../components/ErreurChamp";

// « Codes promo » de l'administration (US-19, #99) : liste des codes et création. Un code n'est
// jamais supprimé (les commandes qui l'ont utilisé le gardent) : on le désactive.
export default function CodesPromo({ codes, maintenant }: { codes: CodePromo[]; maintenant: Date }) {
  return (
    <section className="accueil-section" id="codes-promo">
      <h2 className="accueil-titre">Codes promo</h2>

      <div className="accueil-boite tableau-defilant">
        {codes.length === 0 ? (
          <p>Aucun code promo pour le moment.</p>
        ) : (
          <table className="tableau">
            <thead>
              <tr>
                <th scope="col">Code</th>
                <th scope="col" className="nombre">Rabais</th>
                <th scope="col">Expire le</th>
                <th scope="col" className="nombre">Utilisations</th>
                <th scope="col">Amis seulement?</th>
                <th scope="col">État</th>
                <th scope="col">
                  <span className="visuellement-cache">Action</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {codes.map((c) => (
                <tr key={c.id}>
                  <td>{c.code}</td>
                  <td className="nombre">{c.pourcentage} %</td>
                  <td>{formaterDate(c.expireLe)}</td>
                  <td className="nombre">
                    {c.utilisations} / {c.utilisationsMax ?? "illimité"}
                  </td>
                  <td>{c.reserveAmis ? "Oui" : "Non"}</td>
                  <td>{etatCode(c, maintenant)}</td>
                  <td>
                    {/* Un code expiré est refusé, actif ou non : rien à désactiver ni à réactiver
                        (pour prolonger une promotion, créer un nouveau code) */}
                    {c.expireLe > maintenant && (
                      <Formulaire action={basculerCodePromo}>
                        <input type="hidden" name="codePromoId" value={c.id} />
                        <input type="hidden" name="actif" value={String(!c.actif)} />
                        <button type="submit" className="btn-action">
                          {c.actif ? "Désactiver" : "Réactiver"}
                        </button>
                      </Formulaire>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <Formulaire action={creerCodePromo} className="bloc-ambre formulaire-simple">
        <h3>Créer un code promo</h3>
        <div className="champs-grille">
          <label className="champ">
            Code
            <input name="code" autoComplete="off" autoCapitalize="characters" maxLength={30} required />
            <ErreurChamp nom="code" />
          </label>
          <label className="champ">
            Rabais (%)
            <input name="pourcentage" type="number" min={1} max={100} step={1} required />
            <ErreurChamp nom="pourcentage" />
          </label>
          <label className="champ">
            Expire à la fin du
            <input name="expireLe" type="date" required />
            <ErreurChamp nom="expireLe" />
          </label>
          <label className="champ">
            Utilisations maximales (vide = illimité)
            <input name="utilisationsMax" type="number" min={1} step={1} />
            <ErreurChamp nom="utilisationsMax" />
          </label>
        </div>
        <label className="case">
          <input type="checkbox" name="reserveAmis" defaultChecked />
          Réservé aux Amis du Rûcher
        </label>
        <button type="submit" className="btn-action">
          Créer le code
        </button>
      </Formulaire>
    </section>
  );
}

// État affiché : expiré (en premier : il ne peut plus servir, actif ou non), désactivé par
// l'administrateur, épuisé ou actif
function etatCode(code: CodePromo, maintenant: Date): string {
  if (code.expireLe <= maintenant) return "Expiré";
  if (!code.actif) return "Désactivé";
  if (code.utilisationsMax !== null && code.utilisations >= code.utilisationsMax) return "Épuisé";
  return "Actif";
}
