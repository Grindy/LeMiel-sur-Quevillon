import type { Metadata } from "next";
import { SignIn } from "@clerk/nextjs";
import { redirect } from "next/navigation";
import Banniere from "../../components/Banniere";
import { adresseDeRetour } from "@/lib/retour";
import { obtenirSession } from "@/lib/session";

export const metadata: Metadata = {
  title: "Connexion | LeMiel-sur-Quévillon",
};

// Route « attrape-tout » : Clerk ajoute ses étapes à l'adresse (ex. /connexion/factor-one)
type ConnexionProps = {
  // Page où revenir après (ex. /panier), transmise par Clerk d'une étape à l'autre
  searchParams: Promise<{ redirect_url?: string | string[] }>;
};

export default async function Connexion({ searchParams }: ConnexionProps) {
  const retour = adresseDeRetour((await searchParams).redirect_url);
  if (await obtenirSession()) redirect(retour ?? "/compte");

  return (
    <div className="accueil">
      <Banniere src="/images/abeilles-banniere.jpg" alt="Les abeilles de LeMiel-sur-Quévillon" />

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
