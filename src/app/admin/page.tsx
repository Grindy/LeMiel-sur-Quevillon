import type { Metadata } from "next";
import { redirect } from "next/navigation";
import Banniere from "../components/Banniere";
import Formulaire from "../components/Formulaire";
import TableauDeBord from "./TableauDeBord";
import { produireRapport } from "@/lib/actions/admin";
import { obtenirSession } from "@/lib/session";
import { listerProduitsAdmin } from "@/lib/services/produits";

export const metadata: Metadata = {
  title: "Administration | LeMiel-sur-Quévillon",
};

export default async function Admin() {
  const session = await obtenirSession();
  // Réservé aux administrateurs (RM-08). La vraie protection (#42) sera faite côté serveur
  // dans un layout /admin et dans chaque action.
  if (!session?.estAdmin) redirect("/");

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
