import type { Metadata } from "next";
import { SignUp } from "@clerk/nextjs";
import { redirect } from "next/navigation";
import Banniere from "../../components/Banniere";
import { adresseDeRetour } from "@/lib/retour";
import { obtenirSession } from "@/lib/session";

export const metadata: Metadata = {
  title: "Inscription | LeMiel-sur-Quévillon",
};

// Route « attrape-tout » : Clerk ajoute ses étapes à l'adresse (ex. /inscription/verify-email-address)
type InscriptionProps = {
  // Page où revenir après (ex. /panier), transmise par Clerk d'une étape à l'autre
  searchParams: Promise<{ redirect_url?: string | string[] }>;
};

export default async function Inscription({ searchParams }: InscriptionProps) {
  const retour = adresseDeRetour((await searchParams).redirect_url);
  if (await obtenirSession()) redirect(retour ?? "/compte");

  return (
    <div className="accueil">
      <Banniere src="/images/abeilles-banniere.jpg" alt="Les abeilles de LeMiel-sur-Quévillon" />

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
