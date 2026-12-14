import type { Metadata } from "next";
import Link from "next/link";
import Banniere from "../../components/Banniere";
import NavAdmin from "../NavAdmin";
import { adresseListe, libelleStatutAdmin, lireFiltresCommandesAdmin, STATUTS_COMMANDE } from "@/lib/commandes-admin";
import { formaterDate, formaterHeure, formaterPrix } from "@/lib/format";
import { exigerAdministrateur } from "@/lib/session";
import { listerCommandesAdmin } from "@/lib/services/commandes";

export const metadata: Metadata = {
  title: "Commandes | Administration | LeMiel-sur-Quévillon",
};

// Libellés courts des filtres (le tableau garde les libellés complets du client)
const LIBELLES_FILTRES: Record<(typeof STATUTS_COMMANDE)[number], string> = {
  PAYEE: "Payées",
  EN_ATTENTE: "En attente",
  ANNULEE: "Annulées",
  REMBOURSEE: "Remboursées",
};

type CommandesAdminProps = {
  searchParams: Promise<{ statut?: string | string[]; page?: string | string[] }>;
};

// Deuxième page d'administration (#179, critère A7) : toutes les commandes de tous les clients et leur
// statut de paiement, filtrées par statut et paginées.
export default async function CommandesAdmin({ searchParams }: CommandesAdminProps) {
  // Réservé aux administrateurs (RM-08) : vérifié dans la page elle-même, comme /admin
  await exigerAdministrateur();

  const filtres = lireFiltresCommandesAdmin(await searchParams);
  const { commandes, total, pageCourante, nombrePages, compteParStatut } = await listerCommandesAdmin(filtres);
  const maintenant = new Date();
  const toutes = STATUTS_COMMANDE.reduce((somme, statut) => somme + (compteParStatut[statut] ?? 0), 0);

  const filtresProposes = [
    { statut: null, libelle: "Toutes", nombre: toutes },
    ...STATUTS_COMMANDE.map((statut) => ({
      statut,
      libelle: LIBELLES_FILTRES[statut],
      nombre: compteParStatut[statut] ?? 0,
    })),
  ];

  return (
    <div className="accueil">
      <Banniere src="/produits-banniere.jpg" alt="Les produits de LeMiel-sur-Quévillon" />

      <div className="accueil-sections">
        <NavAdmin active="commandes" />

        <section className="accueil-section" id="commandes">
          <h1 className="accueil-titre">Commandes</h1>

          <nav className="filtres-statut" aria-label="Filtrer par statut">
            {filtresProposes.map(({ statut, libelle, nombre }) => {
              const actif = statut === filtres.statut;
              return (
                <Link
                  key={statut ?? "toutes"}
                  href={adresseListe({ statut, page: 1 })}
                  className={actif ? "onglet onglet-actif" : "onglet"}
                  aria-current={actif ? "page" : undefined}
                  scroll={false}
                >
                  {libelle} ({nombre})
                </Link>
              );
            })}
          </nav>

          <div className="accueil-boite tableau-defilant">
            {commandes.length === 0 ? (
              <p>Aucune commande{filtres.statut ? " avec ce statut" : ""}.</p>
            ) : (
              <table className="tableau">
                <caption className="visuellement-cache">
                  Commandes, de la plus récente à la plus ancienne, page {pageCourante} sur {nombrePages}
                </caption>
                <thead>
                  <tr>
                    <th scope="col">Commande</th>
                    <th scope="col">Passée le</th>
                    <th scope="col">Client</th>
                    <th scope="col">Courriel</th>
                    <th scope="col" className="nombre">
                      Produits
                    </th>
                    <th scope="col" className="nombre">
                      Total
                    </th>
                    <th scope="col">Statut du paiement</th>
                    <th scope="col">Payée le</th>
                  </tr>
                </thead>
                <tbody>
                  {commandes.map((c) => (
                    <tr key={c.id}>
                      <td>n° {c.numero}</td>
                      <td>
                        {formaterDate(c.creeLe)} à {formaterHeure(c.creeLe)}
                      </td>
                      {/* Nom copié à l'achat (RM-07) : conservé même si le compte a été supprimé (ENF-05) */}
                      <td>{c.livraisonNom}</td>
                      <td>{c.utilisateur.anonymiseLe ? "Compte supprimé" : c.utilisateur.courriel}</td>
                      <td className="nombre">{c.nombreProduits}</td>
                      <td className="nombre">{formaterPrix(c.totalEnCents)}</td>
                      <td>{libelleStatutAdmin(c, maintenant)}</td>
                      <td>{c.payeeLe ? `${formaterDate(c.payeeLe)} à ${formaterHeure(c.payeeLe)}` : "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>

          {nombrePages > 1 && (
            <nav className="pagination" aria-label="Pages de la liste des commandes">
              {pageCourante > 1 ? (
                <Link href={adresseListe({ statut: filtres.statut, page: pageCourante - 1 })} className="btn-action">
                  Précédente
                </Link>
              ) : (
                <span />
              )}
              <span>
                Page {pageCourante} sur {nombrePages} ({total} commandes)
              </span>
              {pageCourante < nombrePages ? (
                <Link href={adresseListe({ statut: filtres.statut, page: pageCourante + 1 })} className="btn-action">
                  Suivante
                </Link>
              ) : (
                <span />
              )}
            </nav>
          )}
        </section>
      </div>
    </div>
  );
}
