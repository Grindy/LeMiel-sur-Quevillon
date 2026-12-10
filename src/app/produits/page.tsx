import type { Metadata } from "next";
import Image from "next/image";
import Banniere from "../components/Banniere";
import AjoutPanier from "../components/AjoutPanier";
import { listerProduitsCatalogue } from "@/lib/services/produits";
import { obtenirQuantitesClient } from "@/lib/services/panier";
import { obtenirSession } from "@/lib/session";
import { quantiteRestanteAAjouter, stockDisponiblePourClient } from "@/lib/panier";
import { formaterPrix, libelleSaison } from "@/lib/format";

export const metadata: Metadata = {
  title: "Nos produits | LeMiel-sur-Quévillon",
};

export default async function Produits() {
  const session = await obtenirSession();
  // Quantité déjà dans le panier du client et exemplaires qu'il a réservés, par produit (#140),
  // y compris les réservations d'un produit retiré du panier depuis. Invité : rien, en attendant le
  // panier d'invité (#120).
  const [produits, quantitesClient] = await Promise.all([
    listerProduitsCatalogue(),
    obtenirQuantitesClient(session?.utilisateur.id ?? null),
  ]);

  return (
    <div className="accueil">
      <Banniere src="/produits-banniere.jpg" alt="Les produits de LeMiel-sur-Quévillon" />

      <div className="accueil-sections">
        {produits.length === 0 && (
          <div className="carte-blanche">Aucun produit n&apos;est offert pour le moment.</div>
        )}
        {produits.map((produit) => {
          const { dansLePanier = 0, reserve = 0 } = quantitesClient.get(produit.id) ?? {};
          // Épuisé pour ce client : les exemplaires qu'il a réservés restent à lui (#59), même si le
          // produit est EPUISE pour les autres. Même calcul que ajouterAuPanier.
          const epuise = stockDisponiblePourClient(produit, reserve) === 0;
          const quantiteRestante = quantiteRestanteAAjouter(produit, dansLePanier, reserve);

          return (
            <section key={produit.id} className="accueil-section">
              <h2 className="accueil-titre">{produit.nom}</h2>

              <div className="accueil-boite boite-image carte-produit">
                {epuise && <span className="badge-epuise">Produit épuisé</span>}

                <div className="boite-image-photo">
                  {produit.imageUrl ? (
                    <Image
                      src={produit.imageUrl}
                      alt={produit.nom}
                      fill
                      sizes="(min-width: 780px) 192px, 40vw"
                      className="accueil-banniere-img"
                    />
                  ) : (
                    <span className="photo-absente">Photo à venir</span>
                  )}
                </div>

                <div className="boite-image-texte">
                  <p>{produit.description}</p>
                  <p>
                    <strong>Disponibilité : </strong>
                    <span className={epuise ? "stock-non" : "stock-oui"}>
                      {epuise ? "Rupture de stock" : "En stock"}
                    </span>
                  </p>
                  <p>
                    <strong>Format : </strong>
                    {produit.format}
                  </p>
                  <p>
                    <strong>Prix : </strong>
                    {formaterPrix(produit.prixEnCents)}
                  </p>
                  <p>
                    <strong>Miel de : </strong>
                    {libelleSaison(produit.saison)} {produit.annee}
                  </p>

                  <AjoutPanier
                    produitId={produit.id}
                    nomProduit={produit.nom}
                    quantiteRestante={quantiteRestante}
                    epuise={epuise}
                  />
                </div>
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}
