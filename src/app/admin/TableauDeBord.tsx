"use client";

import { ChevronDown } from "lucide-react";
import { useState } from "react";
import type { ProduitAdmin } from "@/lib/services/produits";
import { formaterPrix, libelleSaisonCourt } from "@/lib/format";
import FormulaireProduit from "./FormulaireProduit";

// Liste des produits; cliquer un produit l'ouvre dans « Modifier un produit » (post-it maquette)
export default function TableauDeBord({ produits }: { produits: ProduitAdmin[] }) {
  const [selectionId, setSelectionId] = useState<string | null>(null);
  const selection = produits.find((p) => p.id === selectionId);

  return (
    <>
      <section className="accueil-section">
        <h2 className="accueil-titre">Tableau de bord</h2>
        <div className="accueil-boite tableau-defilant tableau-admin">
          <table className="tableau">
            <thead>
              <tr>
                <th scope="col">Produit</th>
                <th scope="col">Format</th>
                <th scope="col" className="nombre">Qté</th>
                <th scope="col">Saison</th>
                <th scope="col">Année</th>
                <th scope="col" className="nombre">Prix</th>
                <th scope="col">Taxe</th>
                <th scope="col" className="nombre">Ventes</th>
                <th scope="col">Publié?</th>
              </tr>
            </thead>
            <tbody>
              {produits.map((p) => (
                <tr key={p.id} className={p.id === selectionId ? "ligne-choisie" : undefined}>
                  <td>
                    {/* Nom tronqué avec « … » pour éviter le défilement horizontal; nom complet au survol */}
                    <button
                      type="button"
                      className="btn-lien nom-tronque"
                      title={p.nom}
                      onClick={() => setSelectionId(p.id)}
                      aria-pressed={p.id === selectionId}
                    >
                      {p.nom}
                    </button>
                  </td>
                  <td>{p.format}</td>
                  <td className="nombre">{p.quantiteDisponible}</td>
                  <td>{libelleSaisonCourt(p.saison)}</td>
                  <td>{p.annee}</td>
                  <td className="nombre">{formaterPrix(p.prixEnCents)}</td>
                  <td>{p.statutTaxe === "TAXABLE" ? "O" : "N"}</td>
                  <td className="nombre">{p.ventes}</td>
                  <td>{p.statut === "BROUILLON" ? "Non" : "Oui"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Sections repliables avec la flèche (post-it maquette) */}
      <details className="section-repliable" open>
        <summary className="titre-section">
          Modifier un produit
          <ChevronDown className="icone-repli" aria-hidden="true" />
        </summary>
        {selection ? (
          <FormulaireProduit key={selection.id} produit={selection} />
        ) : (
          <p className="petit-texte">Choisissez un produit dans le tableau de bord pour le modifier.</p>
        )}
      </details>

      <details className="section-repliable" open>
        <summary className="titre-section">
          Créer un produit
          <ChevronDown className="icone-repli" aria-hidden="true" />
        </summary>
        <FormulaireProduit />
      </details>
    </>
  );
}
