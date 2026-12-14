// Essai de concurrence sur le stock (US-02, #67, RM-01) : plusieurs clients paient en même temps les
// derniers exemplaires d'un produit. Vérifie, sur la vraie BD, que jamais plus d'exemplaires ne sont
// réservés que le stock n'en contient.
// Usage : npm run essai:concurrence
//
// Chaque « client » ouvre sa propre transaction et appelle reserverProduit, comme creerCommande au
// clic sur « Payer ma commande » (#59). Une pause garde les transactions ouvertes en même temps.
// Les produits d'essai sont créés publiés (reserverProduit ne réserve qu'un produit EN_STOCK), avec
// un nom qui l'indique, et supprimés à la fin même si un essai échoue (quelques secondes au catalogue).
//
// Le parcours complet avec la carte 4242 (ENF-10) se fait dans le navigateur : voir docs/stripe.md.
//
// Lancé avec la condition « react-server » pour pouvoir importer src/lib/prisma.ts (« server-only »).

import "dotenv/config";
import { prisma } from "../src/lib/prisma";
import { reserverProduit } from "../src/lib/services/reservation";

const NOM_ESSAI = "[Essai de concurrence] ne pas acheter";
const PAUSE_MS = 300;
const TENTATIVES = 25;
const STOCK = 5;

class Refus extends Error {}

async function creerProduitEssai(quantite: number) {
  return prisma.produit.create({
    data: {
      nom: NOM_ESSAI,
      description: "Produit temporaire de scripts/essai-concurrence.ts, supprimé à la fin de l'essai.",
      format: "1 pot",
      prixEnCents: 100,
      quantiteDisponible: quantite,
      saison: "ETE",
      annee: 2026,
      statut: "EN_STOCK",
    },
  });
}

// Un client : réserve chaque produit de sa commande dans une transaction (tout ou rien, comme #59)
async function acheter(commande: { produitId: string; quantite: number }[]): Promise<boolean> {
  try {
    await prisma.$transaction(
      async (tx) => {
        // Même ordre que creerCommande (par id), pour éviter les interblocages
        for (const ligne of [...commande].sort((a, b) => a.produitId.localeCompare(b.produitId))) {
          if (!(await reserverProduit(tx, ligne.produitId, ligne.quantite))) throw new Refus();
        }
        await new Promise((resoudre) => setTimeout(resoudre, PAUSE_MS));
      },
      { timeout: 20_000, maxWait: 20_000 },
    );
    return true;
  } catch (erreur) {
    if (erreur instanceof Refus) return false;
    throw erreur;
  }
}

async function stock(produitId: string) {
  return prisma.produit.findUniqueOrThrow({ where: { id: produitId }, select: { quantiteDisponible: true, statut: true } });
}

let echecs = 0;
function verifier(description: string, condition: boolean, detail: string) {
  console.log(`${condition ? "OK   " : "ÉCHEC"} ${description} (${detail})`);
  if (!condition) echecs++;
}

async function main() {
  const crees: string[] = [];
  try {
    // 1. Deux clients, le dernier exemplaire : un seul réussit
    const dernier = await creerProduitEssai(1);
    crees.push(dernier.id);
    const deux = await Promise.all([1, 2].map(() => acheter([{ produitId: dernier.id, quantite: 1 }])));
    const apres1 = await stock(dernier.id);
    verifier(
      "Dernier exemplaire, 2 clients simultanés : un seul achat",
      deux.filter(Boolean).length === 1 && apres1.quantiteDisponible === 0 && apres1.statut === "EPUISE",
      `${deux.filter(Boolean).length} réussi(s), stock ${apres1.quantiteDisponible}, ${apres1.statut}`,
    );

    // 2. TENTATIVES clients, STOCK exemplaires : exactement STOCK achats réussissent (#180)
    const limite = await creerProduitEssai(STOCK);
    crees.push(limite.id);
    const essais = await Promise.all(
      Array.from({ length: TENTATIVES }, () => acheter([{ produitId: limite.id, quantite: 1 }])),
    );
    const reussis = essais.filter(Boolean).length;
    const apres2 = await stock(limite.id);
    console.log(
      `Tentatives simultanées : ${TENTATIVES} | stock de départ : ${STOCK} | ventes réussies : ${reussis} | refusées : ${TENTATIVES - reussis} | stock final : ${apres2.quantiteDisponible}`,
    );
    verifier(
      `${STOCK} exemplaires, ${TENTATIVES} clients simultanés : ${STOCK} achats, aucune survente`,
      reussis === STOCK && apres2.quantiteDisponible === 0,
      `${reussis} réussi(s), stock ${apres2.quantiteDisponible}`,
    );

    // 3. Tout ou rien : une commande dont un produit manque ne garde aucune réservation
    const a = await creerProduitEssai(5);
    const b = await creerProduitEssai(0);
    crees.push(a.id, b.id);
    const reussi = await acheter([
      { produitId: a.id, quantite: 2 },
      { produitId: b.id, quantite: 1 },
    ]);
    const apres3 = await stock(a.id);
    verifier(
      "Un produit manque : rien n'est réservé (transaction annulée)",
      !reussi && apres3.quantiteDisponible === 5,
      `achat ${reussi ? "réussi" : "refusé"}, stock de l'autre produit ${apres3.quantiteDisponible}`,
    );
  } finally {
    await prisma.produit.deleteMany({ where: { id: { in: crees } } });
    console.log(`${crees.length} produit(s) d'essai supprimé(s).`);
    await prisma.$disconnect();
  }

  if (echecs > 0) {
    console.error(`${echecs} essai(s) en échec.`);
    process.exitCode = 1;
  } else {
    console.log("Tous les essais de concurrence ont réussi.");
  }
}

main().catch(async (erreur) => {
  console.error(erreur);
  process.exitCode = 1;
});
