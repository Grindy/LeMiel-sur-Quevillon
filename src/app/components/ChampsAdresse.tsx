import type { Adresse } from "@prisma/client";

// Champs d'adresse communs au panier et à « Mon compte » (maquette Mon compte).
// Le numéro civique et la rue formeront Adresse.ligne1 dans la branche CRUD.
export default function ChampsAdresse({ adresse }: { adresse?: Adresse }) {
  // Valeurs initiales en mode modification : « 15 rue des Pommiers » → « 15 » + « rue des Pommiers »
  const [, numero = "", rue = ""] = adresse?.ligne1.match(/^(\S+)\s+(.*)$/) ?? [];

  return (
    <div className="champs-grille">
      <label className="champ">
        Prénom
        <input name="prenom" autoComplete="given-name" required />
      </label>
      <label className="champ">
        Nom
        <input name="nom" autoComplete="family-name" required />
      </label>
      <label className="champ">
        Numéro civique
        <input name="numeroCivique" defaultValue={numero} required />
      </label>
      <label className="champ">
        Rue
        <input name="rue" defaultValue={rue} autoComplete="address-line1" required />
      </label>
      <label className="champ">
        Ville
        <input
          name="ville"
          defaultValue={adresse?.ville ?? "Lebel-sur-Quévillon"}
          autoComplete="address-level2"
          required
        />
      </label>
      <label className="champ">
        Code postal
        <input
          name="codePostal"
          defaultValue={adresse?.codePostal ?? ""}
          autoComplete="postal-code"
          placeholder="J0Y 1X0"
          required
        />
      </label>
    </div>
  );
}
