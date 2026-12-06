import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import Banniere from "../components/Banniere";
import Formulaire from "../components/Formulaire";
import { connecter } from "@/lib/actions/compte";
import { obtenirSession } from "@/lib/session";

export const metadata: Metadata = {
  title: "Connexion | LeMiel-sur-Quévillon",
};

export default async function Connexion() {
  if (await obtenirSession()) redirect("/compte");

  return (
    <div className="accueil">
      <Banniere src="/abeilles-banniere.jpg" alt="Les abeilles de LeMiel-sur-Quévillon" />

      <div className="accueil-sections">
        <section className="bloc-formulaire">
          <h2 className="titre-section">Me connecter à mon compte :</h2>
          <Formulaire action={connecter} className="bloc-ambre formulaire-grille">
            <label className="champ">
              Courriel
              <input type="email" name="courriel" autoComplete="email" required />
            </label>
            <label className="champ">
              Mot de passe
              <input type="password" name="motDePasse" autoComplete="current-password" required />
            </label>
            <button type="submit" className="btn-action formulaire-envoyer">
              Me connecter
            </button>
          </Formulaire>
          <p className="lien-croise">
            Vous n&apos;avez pas de compte? <Link href="/inscription">Créez-en un gratuitement!</Link>
          </p>
        </section>
      </div>
    </div>
  );
}
