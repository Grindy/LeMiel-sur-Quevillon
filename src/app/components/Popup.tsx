import Link from "next/link";
import type { ReactNode } from "react";
import { CircleCheck, CircleX } from "lucide-react";

type PopupProps = {
  titre: string;
  type: "succes" | "erreur";
  fermerHref: string; // où mène le bouton « Fermer »
  children: ReactNode;
};

// Popup des maquettes (cadre ambre, intérieur blanc), affichée par-dessus la page
export default function Popup({ titre, type, fermerHref, children }: PopupProps) {
  return (
    <div className="popup-fond">
      <div className="popup" role="dialog" aria-modal="true" aria-labelledby="popup-titre">
        <h2 id="popup-titre" className="popup-titre">
          {titre}
          {type === "succes" ? (
            <CircleCheck className="popup-icone popup-icone-succes" aria-hidden="true" />
          ) : (
            <CircleX className="popup-icone popup-icone-erreur" aria-hidden="true" />
          )}
        </h2>
        {children}
        <Link href={fermerHref} className="btn-action">
          Fermer
        </Link>
      </div>
    </div>
  );
}
