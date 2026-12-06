import type { Metadata } from "next";
import Image from "next/image";
import Banniere from "../components/Banniere";
import { obtenirSession } from "@/lib/session";

export const metadata: Metadata = {
  title: "Amis du Rûcher | LeMiel-sur-Quévillon",
};

export default async function AmisDuRucher() {
  const session = await obtenirSession();

  return (
    <div className="accueil">
      <Banniere src="/abeilles-banniere.jpg" alt="Les abeilles de LeMiel-sur-Quévillon" />

      <div className="accueil-sections">
        <section className="accueil-section">
          <h2 className="accueil-titre">Nous supporter dans notre mission</h2>

          <div className="accueil-boite boite-image">
            <div className="boite-image-photo">
              <Image
                src="/abeilles-2.jpg"
                alt="Abeilles sur un cadre de la ruche"
                fill
                sizes="(min-width: 780px) 192px, 40vw"
                className="accueil-banniere-img"
              />
            </div>

            <div className="boite-image-texte">
              <p>
                En devenant un Ami du Rûcher, vous soutenez l&apos;implantation de l&apos;apiculture
                dans le Nord-du-Québec. En retour, vous recevez des nouvelles exclusives : offres
                promotionnelles, rabais, possibilité de visiter le rûcher, avis des prochaines
                arrivées de produits, tirages et plus encore!
              </p>
              <p>
                <strong>3,00 $ par mois</strong>, prélevé automatiquement chaque mois.
                <br />
                <span className="petit-texte">Prix avant taxes · Annulation en tout temps</span>
              </p>
            </div>
          </div>
        </section>

        {/* Abonnement par Stripe Checkout (#78) et portail client (#81) : branchés plus tard,
            les boutons ne font rien pour l'instant. */}
        <div className="rangee-boutons rangee-centree">
          <button type="button" className="btn-action">
            {session?.estAbonne ? "Gérer mon abonnement" : "Je m'abonne!"}
          </button>
        </div>
      </div>
    </div>
  );
}
