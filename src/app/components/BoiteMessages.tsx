import type { EtatAction } from "@/lib/actions/etat";

// Boîte grise des maquettes « Messages d'erreurs ici » : affiche le résultat d'une action
export default function BoiteMessages({ etat }: { etat: EtatAction }) {
  if (!etat) return null;
  return (
    <p role="status" className={etat.ok ? "boite-messages boite-messages-ok" : "boite-messages"}>
      {etat.message}
    </p>
  );
}
