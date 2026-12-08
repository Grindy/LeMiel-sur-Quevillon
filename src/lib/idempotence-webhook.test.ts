import { describe, expect, it, vi } from "vitest";
import { Prisma } from "@prisma/client";
import { traiterAvecIdempotence, type Gestionnaire, type TransactionWebhook } from "@/lib/idempotence-webhook";

// Fausse base : un registre d'événements (clé primaire = id) et des écritures, validés seulement si la
// transaction réussit, comme une vraie transaction.
function fausseBase() {
  const registre = new Set<string>();
  const ecritures: string[] = [];
  type Tx = TransactionWebhook & { ecrire: (valeur: string) => void };

  async function transaction<T>(travail: (tx: Tx) => Promise<T>): Promise<T> {
    const registreTx = new Set<string>();
    const ecrituresTx: string[] = [];
    const tx: Tx = {
      evenementWebhook: {
        create: async ({ data }) => {
          if (registre.has(data.id) || registreTx.has(data.id)) {
            throw new Prisma.PrismaClientKnownRequestError("Unique constraint failed", {
              code: "P2002",
              clientVersion: "test",
            });
          }
          registreTx.add(data.id);
        },
      },
      ecrire: (valeur) => ecrituresTx.push(valeur),
    };
    const resultat = await travail(tx); // une erreur ici annule tout (rien n'est validé)
    registreTx.forEach((id) => registre.add(id));
    ecritures.push(...ecrituresTx);
    return resultat;
  }

  return { registre, ecritures, transaction };
}

type Tx = TransactionWebhook & { ecrire: (valeur: string) => void };
const evenement = { id: "evt_1", type: "checkout.session.completed" };

describe("traiterAvecIdempotence (RM-14)", () => {
  it("traite un nouvel événement, l'inscrit et renvoie ses tâches lentes", async () => {
    const base = fausseBase();
    const courriel = vi.fn(async () => {});
    const gestionnaires: Record<string, Gestionnaire<typeof evenement, Tx>> = {
      "checkout.session.completed": async (_e, { tx, apres }) => {
        tx.ecrire("commande payée");
        apres(courriel);
      },
    };

    const { resultat, taches } = await traiterAvecIdempotence(evenement, gestionnaires, base.transaction);

    expect(resultat).toBe("traite");
    expect(base.registre.has("evt_1")).toBe(true);
    expect(base.ecritures).toEqual(["commande payée"]);
    expect(taches).toEqual([courriel]);
    expect(courriel).not.toHaveBeenCalled(); // lancée par la route avec after(), pas ici
  });

  it("le même événement reçu deux fois n'est traité qu'une fois", async () => {
    const base = fausseBase();
    const gestionnaire = vi.fn(async (_e: typeof evenement, { tx }: { tx: Tx }) => tx.ecrire("commande payée"));
    const gestionnaires = { "checkout.session.completed": gestionnaire };

    await traiterAvecIdempotence(evenement, gestionnaires, base.transaction);
    const second = await traiterAvecIdempotence(evenement, gestionnaires, base.transaction);

    expect(second).toEqual({ resultat: "deja-traite", taches: [] });
    expect(base.ecritures).toEqual(["commande payée"]); // une seule écriture
    expect(gestionnaire).toHaveBeenCalledTimes(1);
  });

  it("un traitement en échec n'inscrit pas l'événement et ne renvoie aucune tâche : Stripe pourra le renvoyer", async () => {
    const base = fausseBase();
    const courriel = vi.fn(async () => {});
    let essais = 0;
    const gestionnaires: Record<string, Gestionnaire<typeof evenement, Tx>> = {
      "checkout.session.completed": async (_e, { tx, apres }) => {
        apres(courriel);
        tx.ecrire("commande payée");
        essais += 1;
        if (essais === 1) throw new Error("BD indisponible");
      },
    };

    await expect(traiterAvecIdempotence(evenement, gestionnaires, base.transaction)).rejects.toThrow("BD indisponible");
    expect(base.registre.has("evt_1")).toBe(false);
    expect(base.ecritures).toEqual([]);

    // Renvoi de Stripe : cette fois, le traitement réussit
    const renvoi = await traiterAvecIdempotence(evenement, gestionnaires, base.transaction);
    expect(renvoi.resultat).toBe("traite");
    expect(base.ecritures).toEqual(["commande payée"]);
  });

  it("un P2002 levé par le gestionnaire est une vraie erreur, pas « déjà traité »", async () => {
    const base = fausseBase();
    const gestionnaires: Record<string, Gestionnaire<typeof evenement, Tx>> = {
      "checkout.session.completed": async () => {
        throw new Prisma.PrismaClientKnownRequestError("Unique constraint failed", { code: "P2002", clientVersion: "test" });
      },
    };

    await expect(traiterAvecIdempotence(evenement, gestionnaires, base.transaction)).rejects.toThrow(
      "Unique constraint failed",
    );
    expect(base.registre.has("evt_1")).toBe(false); // Stripe pourra le renvoyer
  });

  it("un type sans gestionnaire est ignoré sans être inscrit", async () => {
    const base = fausseBase();
    const resultat = await traiterAvecIdempotence({ id: "evt_2", type: "customer.created" }, {}, base.transaction);
    expect(resultat).toEqual({ resultat: "ignore", taches: [] });
    expect(base.registre.size).toBe(0);
  });
});
