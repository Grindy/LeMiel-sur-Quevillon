import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import Banniere from "../components/Banniere";
import Formulaire from "../components/Formulaire";
import { inscrire } from "@/lib/actions/compte";
import { obtenirSession } from "@/lib/session";

export const metadata: Metadata = {
  title: "Inscription | LeMiel-sur-Quévillon",
};

export default async function Inscription() {
  if (await obtenirSession()) redirect("/compte");

  return (
    <div className="accueil">
      <Banniere src="/abeilles-banniere.jpg" alt="Les abeilles de LeMiel-sur-Quévillon" />

      <div className="accueil-sections">
        <section className="bloc-formulaire">
          <h2 className="titre-section">Me créer un compte :</h2>
          <Formulaire action={inscrire} className="bloc-ambre formulaire-grille">
            <label className="champ">
              Prénom
              <input name="prenom" autoComplete="given-name" required />
            </label>
            <label className="champ">
              Mot de passe
              <input type="password" name="motDePasse" autoComplete="new-password" required />
            </label>
            <label className="champ">
              Nom
              <input name="nom" autoComplete="family-name" required />
            </label>
            <label className="champ">
              Confirmez le mot de passe
              <input type="password" name="confirmation" autoComplete="new-password" required />
            </label>
            <label className="champ">
              Courriel
              <input type="email" name="courriel" autoComplete="email" required />
            </label>
            <button type="submit" className="btn-action formulaire-envoyer">
              S&apos;inscrire
            </button>
          </Formulaire>
          <p className="lien-croise">
            Vous avez déjà un compte? <Link href="/connexion">Connectez-vous!</Link>
          </p>
        </section>
      </div>
    </div>
  );
}
