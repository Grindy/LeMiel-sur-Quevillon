// Cœur du traitement des événements Stripe (#62, RM-14) : idempotence et tâches lentes.
// Module PUR (pas de « server-only ») : la transaction est reçue en paramètre, ce qui permet de le
// tester avec une fausse transaction (idempotence-webhook.test.ts). Branché sur Prisma par
// src/lib/webhooks-stripe.ts.

import { Prisma } from "@prisma/client";

export type EvenementRecu = { id: string; type: string };

// Ce dont un gestionnaire a besoin dans la transaction : inscrire l'événement, puis ses écritures
export type TransactionWebhook = {
  evenementWebhook: { create: (args: { data: { id: string; type: string } }) => Promise<unknown> };
};

export type ContexteEvenement<Tx> = {
  tx: Tx; // toutes les écritures en BD passent par tx
  apres: (tache: () => Promise<void>) => void; // tâche lente, lancée après la validation
};

export type Gestionnaire<E, Tx> = (evenement: E, ctx: ContexteEvenement<Tx>) => Promise<void>;

export type ResultatEvenement = "traite" | "deja-traite" | "ignore";

// - Type sans gestionnaire : ignoré SANS être inscrit (un renvoi sera traité quand le gestionnaire
//   existera).
// - Sinon : inscription et traitement dans la même transaction. Clé en double (P2002) : déjà traité.
//   Toute autre erreur est relancée : la transaction est annulée et Stripe renverra l'événement.
// - Les tâches lentes ne sont renvoyées que si la transaction est validée.
export async function traiterAvecIdempotence<E extends EvenementRecu, Tx extends TransactionWebhook>(
  evenement: E,
  gestionnaires: Partial<Record<string, Gestionnaire<E, Tx>>>,
  transaction: <T>(travail: (tx: Tx) => Promise<T>) => Promise<T>,
): Promise<{ resultat: ResultatEvenement; taches: (() => Promise<void>)[] }> {
  const gestionnaire = gestionnaires[evenement.type];
  if (!gestionnaire) return { resultat: "ignore", taches: [] };

  const taches: (() => Promise<void>)[] = [];
  try {
    await transaction(async (tx) => {
      try {
        await tx.evenementWebhook.create({ data: { id: evenement.id, type: evenement.type } });
      } catch (erreur) {
        // Seul un doublon de CETTE inscription veut dire « déjà traité ». Un P2002 levé par le
        // gestionnaire (autre contrainte unique) est une vraie erreur : Stripe doit réessayer.
        if (erreur instanceof Prisma.PrismaClientKnownRequestError && erreur.code === "P2002") {
          throw new EvenementDejaTraite();
        }
        throw erreur;
      }
      await gestionnaire(evenement, { tx, apres: (tache) => taches.push(tache) });
    });
  } catch (erreur) {
    if (erreur instanceof EvenementDejaTraite) return { resultat: "deja-traite", taches: [] };
    throw erreur;
  }
  return { resultat: "traite", taches };
}

class EvenementDejaTraite extends Error {}
