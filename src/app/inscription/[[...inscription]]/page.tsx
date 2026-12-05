import type { Metadata } from "next";
import { SignUp } from "@clerk/nextjs";
import { redirect } from "next/navigation";
import Banniere from "../../components/Banniere";
import { obtenirSession } from "@/lib/session";

export const metadata: Metadata = {
  title: "Inscription | LeMiel-sur-Quévillon",
};

// Route « attrape-tout » : Clerk ajoute ses étapes à l'adresse (ex. /inscription/verify-email-address)
export default async function Inscription() {
  if (await obtenirSession()) redirect("/compte");

  return (
    <div className="accueil">
      <Banniere src="/abeilles-banniere.jpg" alt="Les abeilles de LeMiel-sur-Quévillon" />

      <div className="accueil-sections">
        <section className="bloc-formulaire bloc-clerk">
          <h2 className="titre-section">Me créer un compte :</h2>
          {/* Prénom, nom, courriel et mot de passe ou Google; vérification du courriel par Clerk */}
          <SignUp path="/inscription" routing="path" signInUrl="/connexion" fallbackRedirectUrl="/compte" />
        </section>
      </div>
    </div>
  );
}
