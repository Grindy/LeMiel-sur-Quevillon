import type { ReactNode } from "react";
import { CircleCheck, CircleX, Clock } from "lucide-react";
import Banniere from "../components/Banniere";

type PageRetourProps = {
  titre: string;
  type: "succes" | "attente" | "erreur";
  children: ReactNode;
};

// Mise en page commune aux retours de Stripe (#182) : /paiement/succes et /paiement/annule
export default function PageRetour({ titre, type, children }: PageRetourProps) {
  return (
    <div className="accueil">
      <Banniere src="/images/produits-banniere.jpg" alt="Les produits de LeMiel-sur-Quévillon" />
      <div className="accueil-sections">
        <section className="accueil-section">
          <h2 className="accueil-titre">{titre}</h2>
          <div className="accueil-boite retour-paiement">
            {type === "succes" && <CircleCheck className="popup-icone popup-icone-succes" aria-hidden="true" />}
            {type === "attente" && <Clock className="popup-icone" aria-hidden="true" />}
            {type === "erreur" && <CircleX className="popup-icone popup-icone-erreur" aria-hidden="true" />}
            {children}
          </div>
        </section>
      </div>
    </div>
  );
}
