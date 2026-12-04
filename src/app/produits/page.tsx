import type { Metadata } from "next";
import Image from "next/image";

export const metadata: Metadata = {
  title: "Nos produits | Le-Miel-sur-Quévillon",
};

const produits = [
  {
    nom: "Miel brut",
    image: "/produit-1.jpg",
    alt: "Pot de miel brut",
    description: "Récolté au cœur de nos forêts nordiques, notre miel brut boréal est extrait à froid pour préserver toute sa richesse naturelle. Pur, non filtré et gorgé de la flore sauvage d'ici, il vous offre une texture authentique et des arômes boisés uniques. Un véritable trésor sauvage de notre miellerie, directement du rayon à votre cuillère.",
    format: 500,
    prix: 13.00,
    enStock: true,
    saison: "Été",
    annee: 2026,
    commentaire: "J'acheterais tout le stock si je pouvais! -Jacques",
    badge: null,
  },
  {
    nom: "Miel barraté",
    image: "/produit-2.jpg",
    alt: "Pot de miel barraté",
    description: "Crémeux à souhait et d'une douceur incomparable, notre miel boréal baraté est travaillé à froid selon une méthode artisanale subtile. Ce brassage lent transforme les cristaux naturels du miel brut en une texture veloutée, ultra-onctueuse et facile à tartiner, sans jamais altérer ses propriétés nutritionnelles.",
    format: 500,
    prix: 15.00,
    enStock: true,
    saison: "Automne",
    annee: 2025,
    commentaire: "Vraiment onctueux, la famille C-A-P-O-T-T-E! -Martine",
    badge: "Quantités limitées!",
  },
  {
    nom: "Caramel au miel",
    image: "/produit-3.jpg",
    alt: "Pot de caramel au miel",
    description: "Gourmand, riche et 100 % naturel, notre caramel au miel marie la douceur de notre miel boréal à l'onctuosité de la crème pure. Cuit à feu doux selon une recette artisanale, il dévoile une texture nappante et un goût réconfortant aux notes subtilement ambrées, sans aucun sucre raffiné ajouté.",
    format: 250,
    prix: 7.50,
    enStock: false,
    saison: "Été",
    annee: 2026,
    commentaire: "Wowww! <3 -Monique",
    badge: "Nouveau!",
  },
];

export default function Produits() {
  return (
    <div className="accueil">
      <section className="accueil-banniere">
        <Image
          src="/produits-banniere.jpg"
          alt="Les produits du Miel-sur-Quévillon"
          fill
          priority
          sizes="(min-width: 780px) 780px, 100vw"
          className="accueil-banniere-img"
        />
      </section>

      <div className="accueil-sections">
        <h3>N’oubliez pas de passer à la miellerie pour faire vos achats et nous dire un petit bonjour! Nous travaillons toujours sur la vente en ligne pour la prochaine saison! Au plaisir de vous voir!</h3>
        {produits.map((produit) => (
          <section key={produit.nom} className="accueil-section">
            <h2 className="accueil-titre">{produit.nom}</h2>

            <div className="accueil-boite boite-image">

            {produit.badge && (
              <span
                className={
                  produit.badge === "Nouveau!" ? "badge badge-nouveau" : "badge badge-urgent"
                }
              >
                {produit.badge}
              </span>)}


              <div className="boite-image-photo">
                <Image
                  src={produit.image}
                  alt={produit.alt}
                  fill
                  sizes="(min-width: 780px) 192px, 40vw"
                  className="accueil-banniere-img"
                />
              </div>

              {/* infos de droite */}
              <div className="boite-image-texte">
                <p>{produit.description}</p>

                <p>
                  <strong>Disponibilité: </strong>
                  <span
                    className={
                      produit.enStock ? "stock-oui" : "stock-non"
                    }
                  >
                    {produit.enStock ? "En stock" : "Rupture de stock"}
                  </span>
                </p>

                <p>
                  <strong>Format: </strong>
                  {produit.format}g
                </p>

                <p>
                  <strong>Prix: </strong>
                  {produit.prix.toFixed(2)}$
                </p>

                <p>
                  <strong>Miel de: </strong>
                  {produit.saison} {produit.annee}
                </p>
                <p>
                    <strong>Commentaire:</strong> {produit.commentaire}
                </p>
              </div>
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}