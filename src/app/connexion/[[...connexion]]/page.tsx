import type { Metadata } from "next";
import { SignIn } from "@clerk/nextjs";
import { redirect } from "next/navigation";
import Banniere from "../../components/Banniere";
import { obtenirSession } from "@/lib/session";

export const metadata: Metadata = {
  title: "Connexion | LeMiel-sur-Quévillon",
};

// Route « attrape-tout » : Clerk ajoute ses étapes à l'adresse (ex. /connexion/factor-one)
export default async function Connexion() {
  if (await obtenirSession()) redirect("/compte");

  return (
    <div className="accueil">
      <Banniere src="/abeilles-banniere.jpg" alt="Les abeilles de LeMiel-sur-Quévillon" />

      <div className="accueil-sections">
        <section className="bloc-formulaire bloc-clerk">
          <h2 className="titre-section">Me connecter à mon compte :</h2>
          {/* Courriel et mot de passe ou Google; erreurs et mot de passe oublié gérés par Clerk */}
          <SignIn path="/connexion" routing="path" signUpUrl="/inscription" fallbackRedirectUrl="/compte" />
        </section>
      </div>
    </div>
  );
}
