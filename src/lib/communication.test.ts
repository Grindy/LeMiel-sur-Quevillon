import { describe, expect, it } from "vitest";
import {
  enPaquets,
  estCodeProposable,
  estDestinataire,
  MESSAGE_MAX,
  messageEnvoi,
  paragraphes,
  SUJET_MAX,
  validerCommunication,
  type CandidatCommunication,
  type CodeProposable,
} from "./communication";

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
    const resultat = validerCommunication({ sujet: "Offre", message: "Texte", codePromoId: "code-1" });
    expect(resultat.ok && resultat.donnees.codePromoId).toBe("code-1");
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
