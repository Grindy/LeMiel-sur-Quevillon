"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { useState } from "react";

/* Icônes (formes Font Awesome, version gratuite) */
const iconeMarche = (
  <svg className="icone-nav" viewBox="0 0 576 512" aria-hidden="true">
    <path d="M30.7 72.3C37.6 48.4 59.5 32 84.4 32l344 0c24.9 0 46.8 16.4 53.8 40.3l23.4 80.2c12.8 43.7-20.1 87.5-65.6 87.5-26.3 0-49.4-14.9-60.8-37.1-11.6 21.9-34.6 37.1-61.4 37.1-26.6 0-49.7-15-61.3-37-11.6 22-34.7 37-61.3 37-26.8 0-49.8-15.1-61.4-37.1-11.4 22.1-34.5 37.1-60.8 37.1-45.6 0-78.4-43.7-65.6-87.5L30.7 72.3zM96.4 352l320 0 0-66.4c7.6 1.6 15.5 2.4 23.5 2.4 14.3 0 28-2.6 40.5-7.2l0 151.2c0 26.5-21.5 48-48 48l-352 0c-26.5 0-48-21.5-48-48l0-151.2c12.5 4.6 26.1 7.2 40.5 7.2 8.1 0 15.9-.8 23.5-2.4l0 66.4z" />
  </svg>
);

const iconeAbeille = (
  <svg className="icone-nav" viewBox="0 0 576 512" aria-hidden="true">
    <path d="M192 96c0-53 43-96 96-96s96 43 96 96l0 3.6c0 15.7-12.7 28.4-28.4 28.4l-135.1 0c-15.7 0-28.4-12.7-28.4-28.4l0-3.6zm345.6 12.8c10.6 14.1 7.7 34.2-6.4 44.8l-97.8 73.3c5.3 8.9 9.3 18.7 11.8 29.1l98.8 0c17.7 0 32 14.3 32 32s-14.3 32-32 32l-96 0 0 32c0 2.6-.1 5.3-.2 7.9l83.4 62.5c14.1 10.6 17 30.7 6.4 44.8s-30.7 17-44.8 6.4l-63.1-47.3c-23.2 44.2-66.5 76.2-117.7 83.9L312 280c0-13.3-10.7-24-24-24s-24 10.7-24 24l0 230.2c-51.2-7.7-94.5-39.7-117.7-83.9L83.2 473.6c-14.1 10.6-34.2 7.7-44.8-6.4s-7.7-34.2 6.4-44.8l83.4-62.5c-.1-2.6-.2-5.2-.2-7.9l0-32-96 0c-17.7 0-32-14.3-32-32s14.3-32 32-32l98.8 0c2.5-10.4 6.5-20.2 11.8-29.1L44.8 153.6c-14.1-10.6-17-30.7-6.4-44.8s30.7-17 44.8-6.4L192 184c12.3-5.1 25.8-8 40-8l112 0c14.2 0 27.7 2.8 40 8l108.8-81.6c14.1-10.6 34.2-7.7 44.8 6.4z" />
  </svg>
);

const iconeEtoile = (
  <svg className="icone-nav icone-etoile" viewBox="0 0 576 512" aria-hidden="true">
    <path d="M316.9 18C311.6 7 300.4 0 288.1 0s-23.4 7-28.8 18L195 150.3 51.4 171.5c-12 1.8-22 10.2-25.7 21.7s-.7 24.2 7.9 32.7L137.8 329 113.2 474.7c-2 12 3 24.2 12.9 31.3s23 8 33.8 2.3l128.3-68.5 128.3 68.5c10.8 5.7 23.9 4.9 33.8-2.3s14.9-19.3 12.9-31.3L438.5 329 542.7 225.9c8.6-8.5 11.7-21.2 7.9-32.7s-13.7-19.9-25.7-21.7L381.2 150.3 316.9 18z" />
  </svg>
);

const iconePanier = (
  <svg className="icone-panier" viewBox="0 0 576 512" aria-hidden="true">
    <path d="M0 24C0 10.7 10.7 0 24 0H69.5c22 0 41.5 12.8 50.6 32h411c26.3 0 45.5 25 38.6 50.4l-41 152.3c-8.5 31.4-37 53.3-69.5 53.3H170.7l5.4 28.5c2.2 11.3 12.1 19.5 23.6 19.5H488c13.3 0 24 10.7 24 24s-10.7 24-24 24H199.7c-34.6 0-64.3-24.6-70.7-58.5L77.4 54.5c-.7-3.8-4-6.5-7.9-6.5H24C10.7 48 0 37.3 0 24zM128 464a48 48 0 1 1 96 0 48 48 0 1 1 -96 0zm336-48a48 48 0 1 1 0 96 48 48 0 1 1 0-96z" />
  </svg>
);

// actifSur : chemins où le bouton est surligné (par défaut, son href)
type LienNav = { href: string; texte: string; icone?: ReactNode; actifSur?: string[] };

type HeaderProps = {
  connecte: boolean; // fourni par le layout, qui lit la session côté serveur
};

export default function Header({ connecte }: HeaderProps) {
  // Chemin de la page affichée (ex. "/produits"), pour surligner le lien actif
  const chemin = usePathname();
  const estActif = (href: string) => chemin.startsWith(href);

  // Les 4 boutons du menu (le panier et le bouton A+/A- suivent « Mon compte »).
  // « Mon compte » mène à la connexion si personne n'est connecté.
  const liensNav: LienNav[] = [
    { href: "/produits", texte: "Nos produits", icone: iconeMarche },
    { href: "/abeilles", texte: "Nos abeilles", icone: iconeAbeille },
    { href: "/amis-du-rucher", texte: "Amis du Rûcher", icone: iconeEtoile },
    {
      href: connecte ? "/compte" : "/connexion",
      texte: "Mon compte",
      actifSur: ["/compte", "/connexion", "/inscription"],
    },
  ];

  // false = texte normal, true = texte agrandi
  const [texteGros, setTexteGros] = useState(false);

  function changerTaille() {
    const nouvelEtat = !texteGros;
    setTexteGros(nouvelEtat);

    if (nouvelEtat) {
      document.documentElement.classList.add("texte-gros");
    } else {
      document.documentElement.classList.remove("texte-gros");
    }
  }

  // Bouton du menu : fond noir et texte jaune quand on est sur sa page
  function boutonNav({ href, texte, icone, actifSur = [href] }: LienNav) {
    const actif = actifSur.some(estActif);
    return (
      <Link
        key={href}
        href={href}
        className={actif ? "btn-nav btn-entete btn-nav-actif" : "btn-nav btn-entete"}
        aria-current={actif ? "page" : undefined}
      >
        {icone}
        <span>{texte}</span>
      </Link>
    );
  }

  const panierActif = estActif("/panier");

  return (
    <header className="entete">
      <div className="entete-contenu">
        {/* Logo */}
        <Link href="/" className="entete-logo" aria-label="Retour à l'accueil">
          <Image
            src="/images/LeMiel_Logo_Sticker_Crop.png"
            alt="Logo LeMiel-sur-Quévillon"
            width={90}
            height={90}
            priority
          />
        </Link>

        {/* Titre + boutons de navigation */}
        <div className="entete-centre">
          <h1 className="entete-titre">LeMiel-sur-Quévillon</h1>

          {/* Boutons du menu, panier et A+/A- sur la même ligne, même espace entre chacun */}
          <div className="entete-boutons">
            <nav className="entete-nav" aria-label="Menu principal">
              {liensNav.map(boutonNav)}

              <Link
                href="/panier"
                className="btn-panier"
                aria-label="Mon panier"
                aria-current={panierActif ? "page" : undefined}
              >
                {iconePanier}
              </Link>
            </nav>

            {/* Bouton A+ / A- */}
            <button
              className="btn-taille"
              onClick={changerTaille}
              aria-label={
                texteGros ? "Revenir à la taille normale" : "Agrandir le texte"
              }
            >
              {texteGros ? "A-" : "A+"}
            </button>
          </div>
        </div>
      </div>
    </header>
  );
}
