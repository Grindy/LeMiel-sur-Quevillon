"use client";

import type { Produit } from "@prisma/client";
import { creerProduit, modifierProduit } from "@/lib/actions/admin";
import { ANNEE_MINIMALE, TYPES_IMAGE } from "@/lib/produit";
import Formulaire from "../components/Formulaire";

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
      className="bloc-ambre formulaire-produit"
    >
      {produit && <input type="hidden" name="produitId" value={produit.id} />}

      <label className="champ">
        Nom
        <input name="nom" defaultValue={produit?.nom} required />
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
      </label>
      <label className="champ">
        Prix unitaire ($)
        <input
          name="prixUnitaire"
          type="number"
          min="0.01"
          step="0.01"
          defaultValue={produit ? (produit.prixEnCents / 100).toFixed(2) : undefined}
          required
        />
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
      </label>
      <label className="champ">
        Format
        <input name="format" defaultValue={produit?.format} placeholder="500 g" required />
      </label>
      <label className="champ">
        Quantité disponible
        {/* Création : au moins 1 exemplaire (US-08); modification : 0 permis (stock épuisé) */}
        <input
          name="quantiteDisponible"
          type="number"
          min={enModification ? 0 : 1}
          defaultValue={produit?.quantiteDisponible}
          required
        />
      </label>
      <label className="champ champ-large">
        Description
        <textarea name="description" rows={4} defaultValue={produit?.description} required />
      </label>
      <label className="champ champ-image">
        Image
        <input name="image" type="file" accept={TYPES_IMAGE.join(",")} />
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
