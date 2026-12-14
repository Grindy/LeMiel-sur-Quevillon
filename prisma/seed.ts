// Seed de démonstration — LeMiel-sur-Quévillon
// Exécuté par `npx prisma db seed` (voir prisma.config.ts) et après `npx prisma migrate reset`.
//
// Bâti à partir de src/lib/services/donnees-demo.ts, du cahier des charges (personas, section 3.3)
// et des maquettes. Les identifiants ne sont jamais écrits à la main : Prisma les génère avec
// @default(cuid()) et les relations utilisent les objets créés.
//
// ATTENTION : le seed VIDE toutes les tables avant de les remplir. Ne pas l'exécuter sur une base
// qui contient de vraies données.

import { PrismaClient, type CodePromo, type Prisma, type Produit } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import dotenv from "dotenv";

dotenv.config();

const adapter = new PrismaPg({
  connectionString: process.env.DATABASE_URL!,
});

export const prisma = new PrismaClient({
  adapter,
});

const JOUR = 24 * 60 * 60 * 1000;
const maintenant = new Date();
const ilYA = (jours: number) => new Date(maintenant.getTime() - jours * JOUR);
const dansNJours = (jours: number) => new Date(maintenant.getTime() + jours * JOUR);

const TPS = 0.05;
const TVQ = 0.09975;
const VILLE = "Lebel-sur-Quévillon";
const CODE_POSTAL = "J0Y 1X0";

// ─── Vider la base (ordre inverse des dépendances) ───────────────────────────

async function viderLaBase() {
  await prisma.evenementWebhook.deleteMany();
  await prisma.paiementAbonnement.deleteMany();
  await prisma.ligneCommande.deleteMany();
  await prisma.commande.deleteMany();
  await prisma.produitPanier.deleteMany();
  await prisma.panier.deleteMany();
  await prisma.abonnement.deleteMany();
  await prisma.planAbonnement.deleteMany();
  await prisma.adresse.deleteMany();
  await prisma.codePromo.deleteMany();
  await prisma.produit.deleteMany();
  await prisma.utilisateur.deleteMany();
}

// ─── Produits ────────────────────────────────────────────────────────────────
// Maquettes (catalogue et panier) + cahier des charges (section 3.3 : pot de miel de 1 kg à 20 $,
// bonbons au miel taxables à 8 $). Couvre les cas de #32 : taxable / non taxable, épuisé depuis
// moins de 30 jours, épuisé depuis plus de 30 jours (masqué du catalogue, RM-11), brouillon.

async function creerProduits() {
  const creer = (data: Parameters<typeof prisma.produit.create>[0]["data"]) =>
    prisma.produit.create({ data });

  return {
    mielBrut500: await creer({
      nom: "Miel brut",
      description:
        "Récolté au cœur de nos forêts nordiques, notre miel brut boréal est extrait à froid pour préserver toute sa richesse naturelle. Pur, non filtré et gorgé de la flore sauvage d'ici, il vous offre une texture authentique et des arômes boisés uniques. Un véritable trésor sauvage de notre miellerie, directement du rayon à votre cuillère.",
      format: "500 g",
      prixEnCents: 1300,
      quantiteDisponible: 98,
      saison: "ETE",
      annee: 2026,
      imageUrl: "/images/produit-1.jpg",
      statutTaxe: "NON_TAXABLE",
      statut: "EN_STOCK",
    }),
    mielBrut1kg: await creer({
      nom: "Miel brut",
      description:
        "Le même miel brut boréal, extrait à froid et non filtré, dans un grand pot de 1 kg pour toute la famille.",
      format: "1 kg",
      prixEnCents: 2000,
      quantiteDisponible: 24,
      saison: "AUTOMNE",
      annee: 2026,
      imageUrl: "/images/produit-1.jpg",
      statutTaxe: "NON_TAXABLE",
      statut: "EN_STOCK",
    }),
    mielBarrate: await creer({
      nom: "Miel barraté",
      description:
        "Crémeux à souhait et d'une douceur incomparable, notre miel boréal baraté est travaillé à froid selon une méthode artisanale subtile. Ce brassage lent transforme les cristaux naturels du miel brut en une texture veloutée, ultra-onctueuse et facile à tartiner, sans jamais altérer ses propriétés nutritionnelles.",
      format: "500 g",
      prixEnCents: 1500,
      quantiteDisponible: 32,
      saison: "AUTOMNE",
      annee: 2025,
      imageUrl: "/images/produit-2.jpg",
      statutTaxe: "NON_TAXABLE",
      statut: "EN_STOCK",
    }),
    bonbons: await creer({
      nom: "Bonbons au miel",
      description:
        "De petits bonbons durs au miel boréal, parfaits pour la poche ou pour adoucir une gorge irritée.",
      format: "20 mcx",
      prixEnCents: 800,
      quantiteDisponible: 31,
      saison: "ETE",
      annee: 2026,
      statutTaxe: "TAXABLE",
      statut: "EN_STOCK",
    }),
    caramel: await creer({
      nom: "Caramel au miel",
      description:
        "Gourmand, riche et 100 % naturel, notre caramel au miel marie la douceur de notre miel boréal à l'onctuosité de la crème pure. Cuit à feu doux selon une recette artisanale, il dévoile une texture nappante et un goût réconfortant aux notes subtilement ambrées, sans aucun sucre raffiné ajouté.",
      format: "250 g",
      prixEnCents: 750,
      quantiteDisponible: 0,
      saison: "ETE",
      annee: 2026,
      imageUrl: "/images/produit-3.jpg",
      statutTaxe: "TAXABLE",
      statut: "EPUISE",
      epuiseLe: ilYA(10), // épuisé depuis moins de 30 jours : encore affiché « Produit épuisé »
    }),
    mielBrutEte2025: await creer({
      nom: "Miel brut",
      description: "Miel brut boréal de la récolte de l'été 2025.",
      format: "1 kg",
      prixEnCents: 1900,
      quantiteDisponible: 0,
      saison: "ETE",
      annee: 2025,
      imageUrl: "/images/produit-1.jpg",
      statutTaxe: "NON_TAXABLE",
      statut: "EPUISE",
      epuiseLe: ilYA(45), // épuisé depuis plus de 30 jours : masqué du catalogue (RM-11)
    }),
    mielCremeux: await creer({
      nom: "Miel crémeux à la canneberge",
      description: "Nouveau produit en préparation.",
      format: "250 g",
      prixEnCents: 1100,
      quantiteDisponible: 40,
      saison: "AUTOMNE",
      annee: 2026,
      statutTaxe: "NON_TAXABLE",
      statut: "BROUILLON",
    }),
  };
}

// ─── Utilisateurs et adresses ────────────────────────────────────────────────
// clerkId reste null tant que Clerk (#38) n'est pas branché.

async function creerUtilisateurs() {
  // Lynda, 66 ans, cliente retraitée (persona) : achats uniques, PAS membre des Amis du Rûcher
  const lynda = await prisma.utilisateur.create({
    data: {
      prenom: "Lynda",
      nom: "Tremblay",
      courriel: "lynda@exemple.com",
      telephone: "819-555-0123", // elle magasine surtout sur son téléphone
      creeLe: ilYA(60),
      adresses: {
        create: {
          // Adresse au nom d'une autre personne, comme sur la maquette « Mon compte »
          prenom: "Mammy",
          nom: "Tremblay",
          telephone: "819-555-0123",
          ligne1: "15 rue des Pommiers",
          ville: VILLE,
          codePostal: CODE_POSTAL,
          parDefaut: true,
          creeLe: ilYA(30),
        },
      },
    },
    include: { adresses: true },
  });

  // Jimmy, 40 ans, fonctionnaire dans un ministère (persona) : Ami du Rûcher (abonnement mensuel),
  // très à l'aise avec la technologie, paie en ligne par carte de crédit.
  // Courriel de test de Clerk (« +clerk_test », instance de développement) : s'inscrire avec cette
  // adresse ne demande que le code 424242, et le compte est relié à cette fiche par le courriel
  // (synchroniserUtilisateur). Entrer le prénom et le nom « Jimmy Gagnon » à l'inscription : ils sont
  // recopiés de Clerk dans la fiche.
  const jimmy = await prisma.utilisateur.create({
    data: {
      prenom: "Jimmy",
      nom: "Gagnon",
      courriel: "jimmy+clerk_test@exemple.com",
      telephone: "819-555-0147",
      creeLe: ilYA(45),
      adresses: {
        create: {
          prenom: "Jimmy",
          nom: "Gagnon",
          telephone: "819-555-0147",
          ligne1: "42 boulevard Quévillon",
          ville: VILLE,
          codePostal: CODE_POSTAL,
          parDefaut: true,
          creeLe: ilYA(45),
        },
      },
      abonnement: {
        create: {
          // Identifiants Stripe fictifs, à remplacer quand Stripe sera branché (#76 et suivants)
          stripeSubscriptionId: "sub_seed_jimmy",
          stripePriceId: "price_seed_amis_du_rucher",
          statut: "ACTIF",
          finPeriodeCourante: dansNJours(20),
          creeLe: ilYA(40),
        },
      },
    },
    include: { adresses: true },
  });

  // Mathieu, administrateur (RM-08). Adresse « .invalid » (domaine réservé, aucun courriel possible) :
  // personne ne peut s'inscrire avec elle et prendre ce rôle. Ne jamais y mettre une adresse
  // « +clerk_test » : son code (424242) est public et le compte serait relié à cette fiche
  // (synchroniserUtilisateur). Pour un vrai compte administrateur : npm run admin:promouvoir (#177).
  const mathieu = await prisma.utilisateur.create({
    data: {
      prenom: "Mathieu",
      nom: "Gosselin",
      courriel: "mathieu@exemple.invalid",
      role: "ADMINISTRATEUR",
      creeLe: ilYA(90),
      adresses: {
        create: {
          // Adresse du panier de la maquette
          prenom: "Mathieu",
          nom: "Gosselin",
          ligne1: "88 rue des Épinettes",
          ville: VILLE,
          codePostal: CODE_POSTAL,
          parDefaut: true,
          creeLe: ilYA(30),
        },
      },
    },
  });

  // Bee, nouveau client : aucune adresse, aucune commande (montre les états vides)
  const stacy = await prisma.utilisateur.create({
    data: { prenom: "Stacy", nom: "Migneault", courriel: "stacy@exemple.com", creeLe: ilYA(2) },
  });

  return { lynda, jimmy, mathieu, stacy };
}

// ─── Plan d'abonnement ───────────────────────────────────────────────────────
// Mêmes valeurs que la migration 20261214230000_plan_abonnement (#181)

async function creerPlan() {
  await prisma.planAbonnement.create({
    data: {
      cle: "amis-du-rucher",
      nom: "Amis du Rûcher",
      description: "Soutenez l'implantation de l'apiculture dans le Nord-du-Québec.",
      prixEnCents: 300, // 3,00 $ par mois avant taxes (section 3.1 du cahier)
      avantages: [
        "Nouvelles exclusives du rûcher par courriel",
        "Offres promotionnelles et codes de rabais réservés aux Amis",
        "Possibilité de visiter le rûcher",
        "Avis des prochaines arrivées de produits",
        "Participation aux tirages",
      ],
    },
  });
}

// ─── Codes promo ─────────────────────────────────────────────────────────────

async function creerCodesPromo() {
  return {
    // Réservé aux Amis du Rûcher (RM-06)
    amis10: await prisma.codePromo.create({
      data: {
        code: "AMIS10",
        pourcentage: 10,
        expireLe: dansNJours(180),
        utilisationsMax: 100,
        reserveAmis: true,
        creeLe: ilYA(30),
      },
    }),
    // Expiré, pour tester le message « Ce code a expiré » (US-19)
    ete2026: await prisma.codePromo.create({
      data: {
        code: "ETE2026",
        pourcentage: 15,
        expireLe: ilYA(60),
        reserveAmis: false,
        creeLe: ilYA(150),
      },
    }),
    // Ouvert à tous, sans maximum : pour essayer un rabais avec un compte qui n'est pas Ami (US-19)
    bienvenue5: await prisma.codePromo.create({
      data: {
        code: "BIENVENUE5",
        pourcentage: 5,
        expireLe: dansNJours(365),
        reserveAmis: false,
        creeLe: ilYA(10),
      },
    }),
    // Nombre maximal d'utilisations atteint : « Ce code n'est plus disponible » (US-19)
    ruche20: await prisma.codePromo.create({
      data: {
        code: "RUCHE20",
        pourcentage: 20,
        expireLe: dansNJours(90),
        utilisationsMax: 1,
        utilisations: 1,
        reserveAmis: false,
        creeLe: ilYA(20),
      },
    }),
  };
}

// ─── Commandes ───────────────────────────────────────────────────────────────
// Taxes et rabais calculés par ligne, en cents, arrondis taxe par taxe (RM-13, section 3.3).
// Les lignes copient le produit au moment de l'achat (RM-07) : le prix payé peut différer du prix actuel.

type Achat = { produit: Produit; quantite: number; prixUnitaireEnCents?: number };

function ligne({ produit, quantite, prixUnitaireEnCents = produit.prixEnCents }: Achat, pourcentage: number) {
  const brut = prixUnitaireEnCents * quantite;
  const rabaisEnCents = Math.round((brut * pourcentage) / 100);
  const net = brut - rabaisEnCents;
  const taxable = produit.statutTaxe === "TAXABLE";
  return {
    produitId: produit.id,
    quantite,
    prixUnitaireEnCents,
    nomProduit: produit.nom,
    formatProduit: produit.format,
    saison: produit.saison,
    annee: produit.annee,
    statutTaxe: produit.statutTaxe,
    rabaisEnCents,
    tpsEnCents: taxable ? Math.round(net * TPS) : 0,
    tvqEnCents: taxable ? Math.round(net * TVQ) : 0,
  };
}

type UtilisateurAvecAdresses = Prisma.UtilisateurGetPayload<{ include: { adresses: true } }>;

async function creerCommande(
  utilisateur: UtilisateurAvecAdresses,
  achats: Achat[],
  ilYAJours: number,
  codePromo?: CodePromo,
) {
  const adresse = utilisateur.adresses[0];
  const lignes = achats.map((a) => ligne(a, codePromo?.pourcentage ?? 0));
  const somme = (cle: "rabaisEnCents" | "tpsEnCents" | "tvqEnCents") =>
    lignes.reduce((total, l) => total + l[cle], 0);

  const sousTotalEnCents = lignes.reduce((total, l) => total + l.prixUnitaireEnCents * l.quantite, 0);
  const rabaisEnCents = somme("rabaisEnCents");
  const tpsEnCents = somme("tpsEnCents");
  const tvqEnCents = somme("tvqEnCents");
  const creeLe = ilYA(ilYAJours);

  if (codePromo) {
    await prisma.codePromo.update({
      where: { id: codePromo.id },
      data: { utilisations: { increment: 1 } },
    });
  }

  return prisma.commande.create({
    data: {
      utilisateurId: utilisateur.id,
      adresseId: adresse.id,
      codePromoId: codePromo?.id,
      statut: "PAYEE",
      livraisonNom: `${adresse.prenom} ${adresse.nom}`,
      livraisonTelephone: adresse.telephone,
      livraisonLigne1: adresse.ligne1,
      livraisonLigne2: adresse.ligne2,
      livraisonVille: adresse.ville,
      livraisonCodePostal: adresse.codePostal,
      sousTotalEnCents,
      rabaisEnCents,
      tpsEnCents,
      tvqEnCents,
      totalEnCents: sousTotalEnCents - rabaisEnCents + tpsEnCents + tvqEnCents,
      expireLe: new Date(creeLe.getTime() + 30 * 60 * 1000), // réservation de 30 min (RM-02)
      payeeLe: new Date(creeLe.getTime() + 5 * 60 * 1000),
      creeLe,
      lignes: { create: lignes },
    },
  });
}

// ─── Programme principal ─────────────────────────────────────────────────────

async function main() {
  await viderLaBase();

  const p = await creerProduits();
  const { lynda, jimmy } = await creerUtilisateurs();
  const codes = await creerCodesPromo();
  await creerPlan();

  // Lynda : deux commandes passées (données de démo). La plus récente reprend le panier de la
  // maquette (60,00 $ + TPS 0,40 $ + TVQ 0,80 $ = 61,20 $); le miel brut 500 g coûtait alors 12 $.
  await creerCommande(lynda, [{ produit: p.mielBrut500, quantite: 2 }], 40);
  await creerCommande(
    lynda,
    [
      { produit: p.mielBrut500, quantite: 1, prixUnitaireEnCents: 1200 },
      { produit: p.mielBrut1kg, quantite: 2 },
      { produit: p.bonbons, quantite: 1 },
    ],
    3,
  );

  // Jimmy : une commande passée avec le code des Amis du Rûcher, avant l'épuisement du caramel
  await creerCommande(
    jimmy,
    [
      { produit: p.mielBarrate, quantite: 1 },
      { produit: p.caramel, quantite: 2 },
    ],
    15,
    codes.amis10,
  );

  // Panier en cours de Lynda (lignes du panier de démo)
  await prisma.panier.create({
    data: {
      utilisateurId: lynda.id,
      lignes: {
        create: [
          { produitId: p.mielBrut500.id, quantite: 1 },
          { produitId: p.mielBarrate.id, quantite: 2 },
          { produitId: p.bonbons.id, quantite: 1 },
        ],
      },
    },
  });

  const [utilisateurs, produits, commandes] = await Promise.all([
    prisma.utilisateur.count(),
    prisma.produit.count(),
    prisma.commande.count(),
  ]);
  console.log(`Seed terminé : ${utilisateurs} utilisateurs, ${produits} produits, ${commandes} commandes.`);
}

main()
  .catch((erreur) => {
    console.error(erreur);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
