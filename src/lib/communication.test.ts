import { describe, expect, it } from "vitest";
import { validerCommunication } from "@/lib/validation/communication";
import {
  destinatairesRestants,
  enPaquets,
  estCodeProposable,
  estDestinataire,
  MESSAGE_MAX,
  messageEnvoi,
  positionsAcceptees,
  paragraphes,
  SUJET_MAX,
  type CandidatCommunication,
  type CodeProposable,
} from "./communication";
import { empreinteCommunication } from "./cle-idempotence";

const maintenant = new Date("2026-12-10T12:00:00Z");
const demain = new Date("2026-12-11T12:00:00Z");
const hier = new Date("2026-12-09T12:00:00Z");

describe("validerCommunication (US-18, #98)", () => {
  it("accepte un sujet et un message, sans code promo", () => {
    expect(validerCommunication({ sujet: "  Miel d'automne  ", message: "Bonjour\r\n\r\nÀ bientôt", codePromoId: "" })).toEqual({
      ok: true,
      donnees: { sujet: "Miel d'automne", message: "Bonjour\n\nÀ bientôt", codePromoId: null },
    });
  });

  it("garde le code promo choisi", () => {
    const resultat = validerCommunication({ sujet: "Offre", message: "Texte", codePromoId: "cmj4n8k2p0000abcdxyz12345" });
    expect(resultat.ok && resultat.donnees.codePromoId).toBe("cmj4n8k2p0000abcdxyz12345");
  });

  it("refuse un code promo qui n'est pas un identifiant", () => {
    const resultat = validerCommunication({ sujet: "Offre", message: "Texte", codePromoId: "code-1" });
    expect(resultat.ok || resultat.erreurs.codePromoId).toEqual(["Ce code promo est introuvable."]);
  });

  it("refuse un sujet ou un message vide", () => {
    expect(validerCommunication({ sujet: "   ", message: "Texte", codePromoId: null }).ok).toBe(false);
    expect(validerCommunication({ sujet: "Sujet", message: " \n ", codePromoId: null }).ok).toBe(false);
    expect(validerCommunication({ sujet: null, message: undefined, codePromoId: null }).ok).toBe(false);
  });

  it("refuse un sujet ou un message trop long", () => {
    expect(validerCommunication({ sujet: "a".repeat(SUJET_MAX + 1), message: "Texte", codePromoId: null }).ok).toBe(false);
    expect(validerCommunication({ sujet: "Sujet", message: "a".repeat(MESSAGE_MAX + 1), codePromoId: null }).ok).toBe(false);
    expect(validerCommunication({ sujet: "a".repeat(SUJET_MAX), message: "a".repeat(MESSAGE_MAX), codePromoId: null }).ok).toBe(true);
  });
});

describe("paragraphes", () => {
  it("sépare les paragraphes par une ligne vide et garde les retours de ligne simples", () => {
    expect(paragraphes("Bonjour\n\nLigne 1\nLigne 2\n \n\nFin")).toEqual([["Bonjour"], ["Ligne 1", "Ligne 2"], ["Fin"]]);
  });
});

describe("estDestinataire (RM-05, RM-06, RM-09)", () => {
  const ami = (modif: Partial<CandidatCommunication> = {}): CandidatCommunication => ({
    anonymiseLe: null,
    recoitCommunications: true,
    abonnement: { statut: "ACTIF", graceJusquA: null },
    ...modif,
  });

  it("un Ami actif (même annulé pour la fin de la période payée) reçoit la communication", () => {
    expect(estDestinataire(ami(), maintenant)).toBe(true);
  });

  it("un Ami en retard reçoit la communication pendant sa grâce seulement", () => {
    expect(estDestinataire(ami({ abonnement: { statut: "EN_RETARD", graceJusquA: demain } }), maintenant)).toBe(true);
    expect(estDestinataire(ami({ abonnement: { statut: "EN_RETARD", graceJusquA: hier } }), maintenant)).toBe(false);
  });

  it("impayé, annulé ou sans abonnement : aucune communication", () => {
    expect(estDestinataire(ami({ abonnement: { statut: "IMPAYE", graceJusquA: null } }), maintenant)).toBe(false);
    expect(estDestinataire(ami({ abonnement: { statut: "ANNULE", graceJusquA: null } }), maintenant)).toBe(false);
    expect(estDestinataire(ami({ abonnement: null }), maintenant)).toBe(false);
  });

  it("un Ami qui a refusé les communications ou un compte anonymisé n'en reçoit pas", () => {
    expect(estDestinataire(ami({ recoitCommunications: false }), maintenant)).toBe(false);
    expect(estDestinataire(ami({ anonymiseLe: hier }), maintenant)).toBe(false);
  });
});

describe("estCodeProposable", () => {
  const code = (modif: Partial<CodeProposable> = {}): CodeProposable => ({
    actif: true,
    reserveAmis: true,
    expireLe: demain,
    utilisations: 0,
    utilisationsMax: null,
    ...modif,
  });

  it("propose un code actif réservé aux Amis, pas expiré ni épuisé", () => {
    expect(estCodeProposable(code(), maintenant)).toBe(true);
    expect(estCodeProposable(code({ utilisations: 4, utilisationsMax: 5 }), maintenant)).toBe(true);
  });

  it("écarte un code désactivé, ouvert à tous, expiré ou épuisé", () => {
    expect(estCodeProposable(code({ actif: false }), maintenant)).toBe(false);
    expect(estCodeProposable(code({ reserveAmis: false }), maintenant)).toBe(false);
    expect(estCodeProposable(code({ expireLe: hier }), maintenant)).toBe(false);
    expect(estCodeProposable(code({ utilisations: 5, utilisationsMax: 5 }), maintenant)).toBe(false);
  });
});

describe("enPaquets", () => {
  it("découpe en paquets de 100 au plus, dans l'ordre", () => {
    const liste = Array.from({ length: 250 }, (_, i) => i);
    const paquets = enPaquets(liste);
    expect(paquets.map((p) => p.length)).toEqual([100, 100, 50]);
    expect(paquets.flat()).toEqual(liste);
  });

  it("une liste vide ne donne aucun paquet; une taille invalide est refusée", () => {
    expect(enPaquets([])).toEqual([]);
    expect(() => enPaquets([1], 0)).toThrow();
  });
});

describe("messageEnvoi", () => {
  it("accorde le nombre", () => {
    expect(messageEnvoi(1)).toBe("Communication envoyée à 1 Ami du Rûcher.");
    expect(messageEnvoi(12)).toBe("Communication envoyée à 12 Amis du Rûcher.");
  });

  it("détaille les adresses refusées par Resend (mode permissif)", () => {
    expect(messageEnvoi(1, [{ courriel: "jimmy@exemple.com", raison: "Invalid `to` field." }])).toBe(
      "Communication envoyée à 1 Ami du Rûcher. 1 adresse refusée par Resend : jimmy@exemple.com (Invalid `to` field.).",
    );
    expect(messageEnvoi(0, [{ courriel: "a@exemple.com", raison: "x" }, { courriel: "b@exemple.com", raison: "y" }])).toBe(
      "Aucun courriel n'a été envoyé. 2 adresses refusées par Resend : a@exemple.com (x); b@exemple.com (y).",
    );
  });

  it("n'affiche que les 5 premières adresses refusées et compte les autres", () => {
    const refuses = Array.from({ length: 7 }, (_, i) => ({ courriel: `ami${i}@exemple.com`, raison: "r" }));
    const message = messageEnvoi(3, refuses);
    expect(message).toContain("7 adresses refusées par Resend");
    expect(message).toContain("ami4@exemple.com");
    expect(message).not.toContain("ami5@exemple.com");
    expect(message).toMatch(/et 2 autre\(s\)\.$/);
  });
});

describe("un même contenu n'est envoyé qu'une fois à chaque Ami (#168)", () => {
  const contenu = { sujet: "Miel d'automne", message: "Bonjour", codePromoId: null };

  it("empreinteCommunication : même contenu, même empreinte; sujet, message ou code différent, autre empreinte", () => {
    expect(empreinteCommunication({ ...contenu })).toBe(empreinteCommunication(contenu));
    expect(empreinteCommunication(contenu)).toMatch(/^[0-9a-f]{64}$/);
    expect(empreinteCommunication({ ...contenu, sujet: "Rappel : Miel d'automne" })).not.toBe(empreinteCommunication(contenu));
    expect(empreinteCommunication({ ...contenu, message: "Bonjour!" })).not.toBe(empreinteCommunication(contenu));
    expect(empreinteCommunication({ ...contenu, codePromoId: "code-1" })).not.toBe(empreinteCommunication(contenu));
  });

  it("empreinteCommunication : le texte est séparé sans ambiguïté (sujet « a|b » ≠ sujet « a » + message « b… »)", () => {
    expect(empreinteCommunication({ sujet: "a", message: "bc", codePromoId: null })).not.toBe(
      empreinteCommunication({ sujet: "ab", message: "c", codePromoId: null }),
    );
  });

  it("destinatairesRestants : retire ceux qui l'ont déjà reçue, garde l'ordre", () => {
    const liste = [{ id: "a" }, { id: "b" }, { id: "c" }, { id: "d" }];
    expect(destinatairesRestants(liste, ["b", "d"])).toEqual([{ id: "a" }, { id: "c" }]);
    expect(destinatairesRestants(liste, [])).toEqual(liste);
    expect(destinatairesRestants(liste, ["a", "b", "c", "d"])).toEqual([]);
  });

  it("scénario du ticket : échec au 2e paquet, puis un Ami ajouté et un Ami retiré avant le nouvel essai", () => {
    const ami = (n: number) => ({ id: `ami-${n}` });
    const premiereListe = Array.from({ length: 250 }, (_, n) => ami(n));

    // 1er essai : le 1er paquet part et est noté, puis l'envoi échoue au 2e paquet
    const [premierPaquet] = enPaquets(premiereListe);
    const notes = positionsAcceptees(0, premierPaquet.length, []).map((position) => premiereListe[position].id);
    expect(notes).toHaveLength(100);

    // Entre les deux essais : ami-10 (déjà servi) se désabonne, un nouvel Ami s'abonne
    const deuxiemeListe = [...premiereListe.filter((a) => a.id !== "ami-10"), ami(999)];
    const restants = destinatairesRestants(deuxiemeListe, notes);

    // Personne du 1er paquet ne la reçoit une 2e fois (même si toute la liste s'est décalée)
    expect(restants.some((a) => notes.includes(a.id))).toBe(false);
    // Tous les autres la reçoivent, nouvel Ami compris
    expect(restants).toHaveLength(150 + 1);
    expect(restants.map((a) => a.id)).toContain("ami-999");
    expect(restants[0].id).toBe("ami-100");
  });

  it("positionsAcceptees : positions dans la liste complète, sans les refusés du paquet", () => {
    expect(positionsAcceptees(0, 3, [])).toEqual([0, 1, 2]);
    // 2e paquet (début à 100), 2e et 4e courriels refusés par Resend : ils seront repris au nouvel essai
    expect(positionsAcceptees(100, 4, [1, 3])).toEqual([100, 102]);
    expect(positionsAcceptees(200, 2, [0, 1])).toEqual([]);
  });

  it("messageEnvoi : indique combien d'Amis l'avaient déjà reçue", () => {
    expect(messageEnvoi(3, [], 0)).toBe("Communication envoyée à 3 Amis du Rûcher.");
    expect(messageEnvoi(3, [], 1)).toBe(
      "Communication envoyée à 3 Amis du Rûcher. 1 Ami l'avait déjà reçue : elle ne lui a pas été renvoyée.",
    );
    expect(messageEnvoi(1, [], 100)).toBe(
      "Communication envoyée à 1 Ami du Rûcher. 100 Amis l'avaient déjà reçue : elle ne leur a pas été renvoyée.",
    );
  });
});
