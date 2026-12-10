import "server-only";

// Compteur des requêtes sensibles en BD (ENF-04, #66). Le calcul est dans src/lib/limite-requetes.ts
// (pur, testé). En BD plutôt qu'en mémoire : sur Vercel, chaque instance du serveur aurait son propre
// compteur et la limite ne serait pas respectée.

import { type ActionLimitee, debutFenetre, limiteDepassee, PLAFOND_COMPTE } from "@/lib/limite-requetes";
import { prisma } from "@/lib/prisma";

// Compte la requête et renvoie true si elle est permise, false si la limite est dépassée.
// Chaque tentative compte, même refusée ensuite (stock insuffisant, etc.). Le compte enregistré est
// plafonné à PLAFOND_COMPTE : insister après le refus n'allonge pas l'attente (revue #156).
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
    // compte. La minute est passée en texte ISO (UTC) et convertie en timestamp sans fuseau, comme
    // Prisma écrit les DateTime : le résultat ne dépend pas du fuseau de la session Postgres, et
    // findUnique et deleteMany retrouvent bien la même ligne (revue #156).
    const [{ compte }] = await prisma.$queryRaw<{ compte: number }[]>`
      INSERT INTO "LimiteRequete" ("cle", "fenetre", "compte")
      VALUES (${cle}, ${fenetre.toISOString()}::timestamp, 1)
      ON CONFLICT ("cle", "fenetre") DO UPDATE
        SET "compte" = LEAST("LimiteRequete"."compte" + 1, ${PLAFOND_COMPTE})
      RETURNING "compte"`;
    const [minutePrecedente] = await Promise.all([
      prisma.limiteRequete.findUnique({ where: { cle_fenetre: { cle, fenetre: precedente } }, select: { compte: true } }),
      // Ménage de TOUTES les minutes plus anciennes, toutes clés confondues : un utilisateur qui ne
      // revient pas (ou dont le compte est supprimé, US-28) ne laisse pas de ligne (revue #156)
      prisma.limiteRequete.deleteMany({ where: { fenetre: { lt: precedente } } }),
    ]);
    const permise = !limiteDepassee(compte, minutePrecedente?.compte ?? 0, maintenant);
    if (!permise) console.warn(`Limite de requêtes dépassée (ENF-04) : ${cle}.`);
    return permise;
  } catch (erreur) {
    console.error(`Limite de requêtes de ${cle} illisible : requête permise.`, erreur);
    return true;
  }
}
