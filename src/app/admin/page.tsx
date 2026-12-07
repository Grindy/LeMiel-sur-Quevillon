import type { Metadata } from "next";
import Banniere from "../components/Banniere";
import Formulaire from "../components/Formulaire";
import TableauDeBord from "./TableauDeBord";
import { produireRapport } from "@/lib/actions/admin";
import { exigerAdministrateur } from "@/lib/session";
import { listerProduitsAdmin } from "@/lib/services/produits";

export const metadata: Metadata = {
  title: "Administration | LeMiel-sur-Quévillon",
};

export default async function Admin() {
  // Réservé aux administrateurs (RM-08, #42) : un invité va à /connexion, un client à l'accueil.
  // Vérifié dans la page et dans chaque action (pas dans un layout, qui n'est pas réévalué à chaque
  // navigation et ne protège pas les server actions).
  await exigerAdministrateur();
  const produits = await listerProduitsAdmin();
  const anneeCourante = new Date().getFullYear();

  return (
    <div className="accueil">
      <Banniere src="/produits-banniere.jpg" alt="Les produits de LeMiel-sur-Quévillon" />

      <div className="accueil-sections">
        <TableauDeBord produits={produits} />

        <section className="accueil-section">
          <h2 className="accueil-titre">Rapport des ventes</h2>
          <Formulaire action={produireRapport} className="formulaire-rapport">
            <label className="champ champ-en-ligne">
              Rapport pour l&apos;année :
              <input name="annee" type="number" min="2026" max={anneeCourante} defaultValue={anneeCourante} required />
            </label>
            <button type="submit" className="btn-action">
              Produire le rapport
            </button>
          </Formulaire>
          <div className="accueil-boite zone-rapport">
            <p>Le rapport des ventes pour l&apos;année sélectionnée s&apos;affichera ici (#87).</p>
          </div>
        </section>
      </div>
    </div>
  );
}
