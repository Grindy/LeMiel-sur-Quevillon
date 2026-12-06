import type { ReactNode } from "react";
import Header from "./components/Header";
import Footer from "./components/Footer";
import { obtenirSession } from "@/lib/session";
import "./globals.css";

export const metadata = {
  title: "LeMiel-sur-Quévillon",
  description: "Miel et produits de la ruche de LeMiel-sur-Quévillon",
};

export default async function RootLayout({ children }: { children: ReactNode }) {
  // Le Header et le Footer changent selon l'utilisateur (Mon compte, bouton Administrer)
  const session = await obtenirSession();

  return (
    <html lang="fr">
      <body>
        <div className="app">
          <Header connecte={session !== null} />
          <main className="contenu">{children}</main>
          <Footer estAdmin={session?.estAdmin ?? false} />
        </div>
      </body>
    </html>
  );
}
