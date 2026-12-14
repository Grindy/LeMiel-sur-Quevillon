import type { Metadata } from "next";
import Image from "next/image";
import Banniere from "../components/Banniere";
import Popup from "../components/Popup";
import BoutonAbonnement from "./BoutonAbonnement";
import { sessionAbonnementPayee } from "@/lib/services/abonnement";
import { obtenirSession } from "@/lib/session";
import { lireRetourAbonnement } from "@/lib/validation/parametres";

export const metadata: Metadata = {
  title: "Amis du Rûcher | LeMiel-sur-Quévillon",
};

type AmisDuRucherProps = {
  // Retour de Stripe après la page de paiement de l'abonnement (#78) :
  // ?abonnement=succes&session_id=cs_… | ?abonnement=abandon
  searchParams: Promise<{ abonnement?: string | string[]; session_id?: string | string[] }>;
};

export default async function AmisDuRucher({ searchParams }: AmisDuRucherProps) {
  // Paramètres validés avec Zod (#174) : une valeur invalide est ignorée (src/lib/validation/parametres.ts)
  const { abonnement, session_id } = lireRetourAbonnement(await searchParams);
  const session = await obtenirSession();
  // Remerciement seulement pour un abonnement payé de cet utilisateur (revue #153)
  const paye =
    abonnement === "succes" && session && session_id
      ? await sessionAbonnementPayee(session.utilisateur.id, session_id)
      : false;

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

        <BoutonAbonnement
          connecte={session !== null}
          estAbonne={session?.estAbonne ?? false}
          abonnementAGerer={session?.abonnementAGerer ?? false}
        />
      </div>

      {abonnement && <PopupAbonnement abonnement={abonnement} paye={paye} prenom={session?.utilisateur.prenom} />}
    </div>
  );
}

// Popups au retour de Stripe (#78). L'abonnement n'est enregistré que par le webhook (#79, RM-15) :
// au retour, il peut ne pas être encore actif, d'où « en cours de confirmation ».
function PopupAbonnement({
  abonnement,
  paye,
  prenom,
}: {
  abonnement: "succes" | "abandon";
  paye: boolean;
  prenom?: string;
}) {
  if (abonnement === "succes" && paye) {
    return (
      <Popup titre={`Merci de votre soutien${prenom ? ` ${prenom}` : ""}!`} type="succes" fermerHref="/amis-du-rucher">
        <p>
          Votre abonnement aux Amis du Rûcher est en cours de confirmation. Il sera actif dans
          quelques instants.
        </p>
      </Popup>
    );
  }

  if (abonnement === "abandon") {
    return (
      <Popup titre="Abonnement non finalisé" type="erreur" fermerHref="/amis-du-rucher">
        <p>Votre abonnement n&apos;a pas été finalisé. Aucun montant n&apos;a été prélevé.</p>
      </Popup>
    );
  }

  return null;
}
