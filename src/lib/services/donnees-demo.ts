import "server-only";

// Données de démonstration utilisées tant que les services ne sont pas branchés sur Prisma.
// Elles suivent exactement les types du schéma (montants en cents) pour que la branche CRUD
// n'ait qu'à remplacer le corps des fonctions de src/lib/services/*.
// À SUPPRIMER quand toutes les fonctions lisent la base de données.

import type {
  Abonnement,
  Adresse,
  Commande,
  Produit,
  Utilisateur,
} from "@prisma/client";

const maintenant = new Date();
const ilYA = (jours: number) => new Date(maintenant.getTime() - jours * 24 * 60 * 60 * 1000);

// ─── Utilisateurs (un par état de la session simulée) ───────────────────────

function utilisateur(
  id: string,
  prenom: string,
  nom: string,
  courriel: string,
  role: Utilisateur["role"] = "CLIENT",
): Utilisateur {
  return {
    id,
    clerkId: null,
    prenom,
    nom,
    courriel,
    telephone: null,
    role,
    stripeCustomerId: null,
    anonymiseLe: null,
    creeLe: ilYA(60),
    modifieLe: ilYA(60),
  };
}

export const utilisateursDemo = {
  // Nouveau client : aucune adresse ni commande (montre les états vides)
  client: utilisateur("demo-client", "Bee", "McBee", "bee@exemple.com"),
  // Client abonné aux Amis du Rûcher, avec adresse et historique
  abonne: utilisateur("demo-abonne", "Lynda", "Tremblay", "lynda@exemple.com"),
  admin: utilisateur("demo-admin", "Mathieu", "Admin", "admin@exemple.com", "ADMINISTRATEUR"),
};

// ─── Produits ────────────────────────────────────────────────────────────────

function produit(p: Omit<Produit, "creeLe" | "modifieLe">): Produit {
  return { ...p, creeLe: ilYA(90), modifieLe: ilYA(5) };
}

export const produitsDemo: Produit[] = [
  produit({
    id: "demo-miel-brut",
    nom: "Miel brut",
    description:
      "Récolté au cœur de nos forêts nordiques, notre miel brut boréal est extrait à froid pour préserver toute sa richesse naturelle. Pur, non filtré et gorgé de la flore sauvage d'ici, il vous offre une texture authentique et des arômes boisés uniques. Un véritable trésor sauvage de notre miellerie, directement du rayon à votre cuillère.",
    format: "500 g",
    prixEnCents: 1300,
    quantiteDisponible: 98,
    saison: "ETE",
    annee: 2026,
    imageUrl: "/produit-1.jpg",
    statutTaxe: "NON_TAXABLE",
    statut: "EN_STOCK",
    epuiseLe: null,
  }),
  produit({
    id: "demo-miel-barrate",
    nom: "Miel barraté",
    description:
      "Crémeux à souhait et d'une douceur incomparable, notre miel boréal baraté est travaillé à froid selon une méthode artisanale subtile. Ce brassage lent transforme les cristaux naturels du miel brut en une texture veloutée, ultra-onctueuse et facile à tartiner, sans jamais altérer ses propriétés nutritionnelles.",
    format: "500 g",
    prixEnCents: 1500,
    quantiteDisponible: 32,
    saison: "AUTOMNE",
    annee: 2025,
    imageUrl: "/produit-2.jpg",
    statutTaxe: "NON_TAXABLE",
    statut: "EN_STOCK",
    epuiseLe: null,
  }),
  produit({
    id: "demo-bonbons",
    nom: "Bonbons au miel",
    description:
      "De petits bonbons durs au miel boréal, parfaits pour la poche ou pour adoucir une gorge irritée.",
    format: "20 mcx",
    prixEnCents: 800,
    quantiteDisponible: 31,
    saison: "ETE",
    annee: 2026,
    imageUrl: null,
    statutTaxe: "TAXABLE",
    statut: "EN_STOCK",
    epuiseLe: null,
  }),
  produit({
    id: "demo-caramel",
    nom: "Caramel au miel",
    description:
      "Gourmand, riche et 100 % naturel, notre caramel au miel marie la douceur de notre miel boréal à l'onctuosité de la crème pure. Cuit à feu doux selon une recette artisanale, il dévoile une texture nappante et un goût réconfortant aux notes subtilement ambrées, sans aucun sucre raffiné ajouté.",
    format: "250 g",
    prixEnCents: 750,
    quantiteDisponible: 0,
    saison: "ETE",
    annee: 2026,
    imageUrl: "/produit-3.jpg",
    statutTaxe: "TAXABLE",
    statut: "EPUISE",
    epuiseLe: ilYA(10),
  }),
  produit({
    id: "demo-miel-cremeux",
    nom: "Miel crémeux à la canneberge",
    description: "Nouveau produit en préparation.",
    format: "250 g",
    prixEnCents: 1100,
    quantiteDisponible: 40,
    saison: "AUTOMNE",
    annee: 2026,
    imageUrl: null,
    statutTaxe: "NON_TAXABLE",
    statut: "BROUILLON",
    epuiseLe: null,
  }),
];

// Ventes de l'année par produit (pour le tableau de bord admin)
export const ventesDemo: Record<string, number> = {
  "demo-miel-brut": 64,
  "demo-miel-barrate": 9,
  "demo-bonbons": 32,
  "demo-caramel": 41,
  "demo-miel-cremeux": 0,
};

// ─── Panier ──────────────────────────────────────────────────────────────────

export const lignesPanierDemo: { produitId: string; quantite: number }[] = [
  { produitId: "demo-miel-brut", quantite: 1 },
  { produitId: "demo-miel-barrate", quantite: 2 },
  { produitId: "demo-bonbons", quantite: 1 },
];

// ─── Adresses ────────────────────────────────────────────────────────────────

export const adressesDemo: Adresse[] = [
  {
    id: "demo-adresse-1",
    utilisateurId: utilisateursDemo.abonne.id,
    prenom: "Mammy",
    nom: "McBee",
    telephone: "819-555-0123",
    ligne1: "15 rue des Pommiers",
    ligne2: null,
    ville: "Lebel-sur-Quévillon",
    province: "QC",
    codePostal: "J0Y 1X0",
    parDefaut: true,
    creeLe: ilYA(30),
  },
  {
    id: "demo-adresse-2",
    utilisateurId: utilisateursDemo.admin.id,
    prenom: "Bee",
    nom: "McBee",
    telephone: null,
    ligne1: "88 rue des Épinettes",
    ligne2: null,
    ville: "Lebel-sur-Quévillon",
    province: "QC",
    codePostal: "J0Y 1X0",
    parDefaut: true,
    creeLe: ilYA(30),
  },
];

// ─── Commandes ───────────────────────────────────────────────────────────────

function commande(
  id: string,
  numero: number,
  jours: number,
  sousTotalEnCents: number,
  tpsEnCents: number,
  tvqEnCents: number,
): Commande {
  return {
    id,
    numero,
    utilisateurId: utilisateursDemo.abonne.id,
    adresseId: "demo-adresse-1",
    codePromoId: null,
    statut: "PAYEE",
    livraisonNom: "Mammy McBee",
    livraisonTelephone: "819-555-0123",
    livraisonLigne1: "15 rue des Pommiers",
    livraisonLigne2: null,
    livraisonVille: "Lebel-sur-Quévillon",
    livraisonCodePostal: "J0Y 1X0",
    sousTotalEnCents,
    rabaisEnCents: 0,
    tpsEnCents,
    tvqEnCents,
    totalEnCents: sousTotalEnCents + tpsEnCents + tvqEnCents,
    stripeCheckoutSessionId: null,
    stripePaymentIntentId: null,
    expireLe: ilYA(jours),
    payeeLe: ilYA(jours),
    creeLe: ilYA(jours),
  };
}

export const commandesDemo: Commande[] = [
  commande("demo-commande-12", 12, 3, 6000, 40, 80),
  commande("demo-commande-7", 7, 40, 2600, 0, 0),
];

// ─── Abonnement ──────────────────────────────────────────────────────────────

export const abonnementsDemo: Abonnement[] = [
  {
    id: "demo-abonnement-1",
    utilisateurId: utilisateursDemo.abonne.id,
    stripeSubscriptionId: "sub_demo",
    stripePriceId: "price_demo",
    statut: "ACTIF",
    finPeriodeCourante: new Date(maintenant.getTime() + 20 * 24 * 60 * 60 * 1000),
    annuleFinPeriode: false,
    graceJusquA: null,
    creeLe: ilYA(100),
    modifieLe: ilYA(10),
  },
];
