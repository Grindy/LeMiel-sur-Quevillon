import Link from "next/link";
import { ORGANISME } from "@/lib/organisme";

const COURRIEL_CONTACT = ORGANISME.courriel;

type FooterProps = {
  estAdmin: boolean; // un administrateur connecté voit le bouton « Administrer »
};

export default function Footer({ estAdmin }: FooterProps) {
  // L'année se met à jour toute seule
  const annee = new Date().getFullYear();

  return (
    <footer className="pied">
      <div className="pied-centre">
        <p>Copyright © LMSQ {annee}</p>
        {estAdmin && (
          <Link href="/admin" className="btn-administrer">
            Administrer
          </Link>
        )}
      </div>

      {/* Ouvre le logiciel de courriel avec l'adresse déjà remplie */}
      <a href={`mailto:${COURRIEL_CONTACT}`} className="pied-contact">
        <span>Nous contacter</span>
        {/* Icône enveloppe (forme Font Awesome, version gratuite) */}
        <svg className="icone-courriel" viewBox="0 0 512 512" aria-hidden="true">
          <path d="M48 64C21.5 64 0 85.5 0 112c0 15.1 7.1 29.3 19.2 38.4L236.8 313.6c11.4 8.5 27 8.5 38.4 0L492.8 150.4c12.1-9.1 19.2-23.3 19.2-38.4c0-26.5-21.5-48-48-48H48zM0 176V384c0 35.3 28.7 64 64 64H448c35.3 0 64-28.7 64-64V176L294.4 339.2c-22.8 17.1-54 17.1-76.8 0L0 176z" />
        </svg>
      </a>
    </footer>
  );
}
