import Link from "next/link";

// Affichée par notFound() dans le détail d'une commande : numéro invalide, inexistant ou commande
// d'un autre client (RM-08). Le même message pour les trois : on ne révèle pas qu'une commande existe.
export default function CommandeIntrouvable() {
  return (
    <div className="accueil-sections">
      <div className="carte-blanche texte-centre">
        <p>Cette commande est introuvable.</p>
        <p>
          <Link href="/compte">Retour à mon compte</Link>
        </p>
      </div>
    </div>
  );
}
