import type { ReactNode } from "react";
import { ClerkProvider } from "@clerk/nextjs";
import Header from "./components/Header";
import Footer from "./components/Footer";
import FusionPanier from "./components/FusionPanier";
import { apparenceClerk, localisationClerk } from "@/lib/apparence-clerk";
import { obtenirSession } from "@/lib/session";
import { temoinPanierPresent } from "@/lib/services/panier-invite";
import "./globals.css";

export const metadata = {
  title: "LeMiel-sur-Quévillon",
  description: "Miel et produits de la ruche de LeMiel-sur-Quévillon",
};

export default async function RootLayout({ children }: { children: ReactNode }) {
  // Le Header et le Footer changent selon l'utilisateur (Mon compte, bouton Administrer)
  const session = await obtenirSession();
  // Panier d'invité à verser dans le compte après la connexion ou l'inscription (#120)
  const fusionnerPanier = session !== null && (await temoinPanierPresent());

  return (
    // Clerk : connexion, inscription et session, en français et aux couleurs du site
    <ClerkProvider
      localization={localisationClerk}
      appearance={apparenceClerk}
      signInUrl="/connexion"
      signUpUrl="/inscription"
      afterSignOutUrl="/"
    >
      <html lang="fr">
        <body>
          <div className="app">
            <Header connecte={session !== null} />
            <main className="contenu">
              {fusionnerPanier && <FusionPanier />}
              {children}
            </main>
            <Footer estAdmin={session?.estAdmin ?? false} />
          </div>
        </body>
      </html>
    </ClerkProvider>
  );
}
