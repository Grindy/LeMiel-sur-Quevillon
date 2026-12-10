import Formulaire from "../components/Formulaire";
import { modifierPreferenceCommunications } from "@/lib/actions/communications";

// Case « Recevoir les communications » d'un Ami du Rûcher (US-18, #98) : se désabonner des courriels
// sans annuler l'abonnement (Loi canadienne anti-pourriel). Chaque communication mène ici
// (/compte#communications).
export default function PreferenceCommunications({ recoit }: { recoit: boolean }) {
  return (
    <Formulaire action={modifierPreferenceCommunications} className="accueil-boite formulaire-simple">
      <label className="case">
        <input type="checkbox" name="recoitCommunications" defaultChecked={recoit} />
        Recevoir par courriel les communications et les offres exclusives des Amis du Rûcher
      </label>
      <button type="submit" className="btn-action">
        Enregistrer
      </button>
    </Formulaire>
  );
}
