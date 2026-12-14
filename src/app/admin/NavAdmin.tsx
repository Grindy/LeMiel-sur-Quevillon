import Link from "next/link";

// Menu des pages d'administration (#179) : le tableau de bord (/admin) et la liste des commandes
// (/admin/commandes). Server Component : la page active est passée en prop, pas lue avec usePathname().
const PAGES = [
  { href: "/admin", cle: "tableau", libelle: "Tableau de bord" },
  { href: "/admin/commandes", cle: "commandes", libelle: "Commandes" },
] as const;

export type PageAdmin = (typeof PAGES)[number]["cle"];

export default function NavAdmin({ active }: { active: PageAdmin }) {
  return (
    <nav className="rangee-boutons" aria-label="Administration">
      {PAGES.map((page) => (
        <Link
          key={page.cle}
          href={page.href}
          className={page.cle === active ? "btn-nav btn-nav-actif" : "btn-nav"}
          aria-current={page.cle === active ? "page" : undefined}
        >
          {page.libelle}
        </Link>
      ))}
    </nav>
  );
}
