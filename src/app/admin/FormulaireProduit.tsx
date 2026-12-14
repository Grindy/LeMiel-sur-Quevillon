"use client";

import type { Produit } from "@prisma/client";
import type { ChangeEvent } from "react";
import { creerProduit, modifierProduit } from "@/lib/actions/admin";
import { ANNEE_MINIMALE, PRIX_MAX_EN_CENTS, QUANTITE_MAX_PRODUIT, TYPES_IMAGE, validerImage } from "@/lib/validation/produit";
import Formulaire from "../components/Formulaire";
import ErreurChamp from "../components/ErreurChamp";

// Vérifie la photo dès qu'elle est choisie, avec la même règle que le serveur (validerImage). Une
// photo trop lourde n'atteint jamais la server action : Next refuse les envois de plus de 5 Mo
// (bodySizeLimit, next.config.ts) et Vercel ceux de plus de 4,5 Mo, avant que l'action puisse
// répondre. Un champ invalide (setCustomValidity) bloque l'envoi du formulaire.
function verifierPhoto(evenement: ChangeEvent<HTMLInputElement>) {
  const champ = evenement.currentTarget;
  const resultat = validerImage(champ.files?.[0]);
  champ.setCustomValidity(resultat.succes ? "" : resultat.erreur);
  if (!resultat.succes) champ.reportValidity();
}

const saisons = [
  { valeur: "PRINTEMPS", libelle: "Printemps" },
  { valeur: "ETE", libelle: "Été" },
  { valeur: "AUTOMNE", libelle: "Automne" },
  { valeur: "HIVER", libelle: "Hiver" },
];

// Formulaire « Créer un produit » ou, avec un produit, « Modifier un produit » (#44, #47)
export default function FormulaireProduit({ produit }: { produit?: Produit }) {
  const enModification = produit !== undefined;

  return (
    <Formulaire
      action={enModification ? modifierProduit : creerProduit}
      aideEchec="Si vous avez joint une photo, elle est peut-être trop lourde (4 Mo au plus)."
      className="bloc-ambre formulaire-produit"
    >
      {produit && <input type="hidden" name="produitId" value={produit.id} />}

      <label className="champ">
        Nom
        <input name="nom" defaultValue={produit?.nom} required />
        <ErreurChamp nom="nom" />
      </label>
      <label className="champ">
        Saison
        <select name="saison" defaultValue={produit?.saison ?? "ETE"}>
          {saisons.map((s) => (
            <option key={s.valeur} value={s.valeur}>
              {s.libelle}
            </option>
          ))}
        </select>
        <ErreurChamp nom="saison" />
      </label>
      <label className="champ">
        Prix unitaire ($)
        <input
          name="prixUnitaire"
          type="number"
          min="0.01"
          max={PRIX_MAX_EN_CENTS / 100}
          step="0.01"
          defaultValue={produit ? (produit.prixEnCents / 100).toFixed(2) : undefined}
          required
        />
        <ErreurChamp nom="prixUnitaire" />
      </label>
      <label className="champ">
        Année
        <input
          name="annee"
          type="number"
          min={ANNEE_MINIMALE}
          max={new Date().getFullYear()}
          defaultValue={produit?.annee ?? new Date().getFullYear()}
          required
        />
        <ErreurChamp nom="annee" />
      </label>
      <label className="champ">
        Format
        <input name="format" defaultValue={produit?.format} placeholder="500 g" required />
        <ErreurChamp nom="format" />
      </label>
      <label className="champ">
        Quantité disponible
        {/* Création : au moins 1 exemplaire (US-08); modification : 0 permis (stock épuisé) */}
        <input
          name="quantiteDisponible"
          type="number"
          min={enModification ? 0 : 1}
          max={QUANTITE_MAX_PRODUIT}
          defaultValue={produit?.quantiteDisponible}
          required
        />
        <ErreurChamp nom="quantiteDisponible" />
      </label>
      <label className="champ champ-large">
        Description
        <textarea name="description" rows={4} defaultValue={produit?.description} required />
        <ErreurChamp nom="description" />
      </label>
      <label className="champ champ-image">
        Image
        <input name="image" type="file" accept={TYPES_IMAGE.join(",")} onChange={verifierPhoto} />
        <ErreurChamp nom="image" />
      </label>

      <label className="case">
        <input
          type="checkbox"
          name="appliquerTaxes"
          defaultChecked={produit ? produit.statutTaxe === "TAXABLE" : true}
        />
        Appliquer les taxes?
      </label>
      <label className="case">
        <input
          type="checkbox"
          name="publier"
          defaultChecked={produit ? produit.statut !== "BROUILLON" : true}
        />
        Publier immédiatement ce produit
      </label>

      <button type="submit" className="btn-action formulaire-envoyer">
        {enModification ? "Modifier le produit" : "Créer le produit"}
      </button>
    </Formulaire>
  );
}
