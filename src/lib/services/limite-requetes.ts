import "server-only";

// Compteur des requêtes sensibles en BD (ENF-04, #66). Le calcul est dans src/lib/limite-requetes.ts
// (pur, testé). En BD plutôt qu'en mémoire : sur Vercel, chaque instance du serveur aurait son propre
// compteur et la limite ne serait pas respectée.

import { type ActionLimitee, debutFenetre, limiteDepassee } from "@/lib/limite-requetes";
import { prisma } from "@/lib/prisma";

// Compte la requête et renvoie true si elle est permise, false si la limite est dépassée.
// Chaque tentative compte, même refusée ensuite (adresse invalide, stock insuffisant, etc.).
// Si le compteur ne peut pas être lu (BD indisponible, migration pas encore appliquée), la requête
// est permise et l'erreur journalisée : la limite protège les actions, elle ne doit pas les bloquer.
export async function requetePermise(
  action: ActionLimitee,
  utilisateurId: string,
  maintenant: Date = new Date(),
): Promise<boolean> {
  const cle = `${action}:${utilisateurId}`;
  const fenetre = debutFenetre(maintenant);
  const precedente = new Date(fenetre.getTime() - 60_000);

  try {
    // Incrément atomique (INSERT … ON CONFLICT) : deux requêtes simultanées ne lisent jamais le même
    // compte
    const [{ compte }] = await prisma.$queryRaw<{ compte: number }[]>`
      INSERT INTO "LimiteRequete" ("cle", "fenetre", "compte") VALUES (${cle}, ${fenetre}, 1)
      ON CONFLICT ("cle", "fenetre") DO UPDATE SET "compte" = "LimiteRequete"."compte" + 1
      RETURNING "compte"`;
    const [minutePrecedente] = await Promise.all([
      prisma.limiteRequete.findUnique({ where: { cle_fenetre: { cle, fenetre: precedente } }, select: { compte: true } }),
      // Ménage : les minutes plus anciennes ne servent plus
      prisma.limiteRequete.deleteMany({ where: { cle, fenetre: { lt: precedente } } }),
    ]);
    const permise = !limiteDepassee(compte, minutePrecedente?.compte ?? 0, maintenant);
    if (!permise) console.warn(`Limite de requêtes dépassée (ENF-04) : ${cle}.`);
    return permise;
  } catch (erreur) {
    console.error(`Limite de requêtes de ${cle} illisible : requête permise.`, erreur);
    return true;
  }
}
