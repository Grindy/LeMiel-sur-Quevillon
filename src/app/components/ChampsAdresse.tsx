import type { Adresse } from "@prisma/client";

// Champs d'adresse communs au panier et à « Mon compte » (maquette Mon compte).
// Le prénom et le nom sont ceux du destinataire (Adresse.prenom/nom), pas forcément du titulaire du compte.
// Le numéro civique et la rue formeront Adresse.ligne1 dans la branche CRUD.
export default function ChampsAdresse({ adresse }: { adresse?: Adresse }) {
  // Valeurs initiales en mode modification : « 15 rue des Pommiers » → « 15 » + « rue des Pommiers »
  const [, numero = "", rue = ""] = adresse?.ligne1.match(/^(\S+)\s+(.*)$/) ?? [];

  return (
    <div className="champs-grille">
      <label className="champ">
        Prénom
        <input name="prenom" defaultValue={adresse?.prenom} autoComplete="given-name" required />
      </label>
      <label className="champ">
        Nom
        <input name="nom" defaultValue={adresse?.nom} autoComplete="family-name" required />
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
      {/* Facultatif : sans téléphone, on joint le client par le courriel de son compte */}
      <label className="champ">
        Téléphone (facultatif)
        <input
          name="telephone"
          type="tel"
          defaultValue={adresse?.telephone ?? ""}
          autoComplete="tel"
          placeholder="819-555-0123"
          aria-describedby="aide-telephone"
        />
        <span id="aide-telephone" className="petit-texte">
          Pour vous joindre lors de la livraison; sinon, nous utiliserons votre courriel.
        </span>
      </label>
    </div>
  );
}
