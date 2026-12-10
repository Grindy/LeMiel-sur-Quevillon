import { describe, expect, it } from "vitest";
import { cleIdempotenceContenu, type ContenuCourriel } from "@/lib/cle-idempotence";

const contenu: ContenuCourriel = {
  from: "LeMiel-sur-Quévillon <recus@exemple.com>",
  to: "livreur@exemple.com",
  subject: "Commande n° 12 à livrer — Lynda",
  html: "<p>Commande</p>",
  text: "Commande",
  replyTo: "lynda@exemple.com",
};

describe("cleIdempotenceContenu (revue #158)", () => {
  it("garde la clé de départ et ajoute une empreinte de 16 caractères", () => {
    expect(cleIdempotenceContenu("livraison-c1", contenu)).toMatch(/^livraison-c1-[0-9a-f]{16}$/);
  });

  it("même courriel → même clé (webhook rejoué : un seul envoi)", () => {
    expect(cleIdempotenceContenu("livraison-c1", { ...contenu })).toBe(cleIdempotenceContenu("livraison-c1", contenu));
    expect(cleIdempotenceContenu("livraison-c1", { ...contenu, to: ["livreur@exemple.com"] })).toBe(
      cleIdempotenceContenu("livraison-c1", contenu),
    );
  });

  it.each([
    ["expéditeur corrigé", { from: "LeMiel-sur-Quévillon <onboarding@resend.dev>" }],
    ["destinataire corrigé", { to: "autre-livreur@exemple.com" }],
    ["adresse de réponse retrouvée", { replyTo: undefined }],
    ["contenu différent", { text: "Commande modifiée" }],
  ])("%s → autre clé (pas de 409 de Resend)", (_cas, modifs) => {
    expect(cleIdempotenceContenu("livraison-c1", { ...contenu, ...modifs })).not.toBe(
      cleIdempotenceContenu("livraison-c1", contenu),
    );
  });

  it("autre commande → autre clé", () => {
    expect(cleIdempotenceContenu("livraison-c2", contenu)).not.toBe(cleIdempotenceContenu("livraison-c1", contenu));
  });
});

describe("cleIdempotenceContenu : paquet d'un envoi groupé (US-18)", () => {
  const courriel = (to: string) => ({ from: "a@exemple.com", to, subject: "Sujet", html: "<p>x</p>", text: "x" });

  it("même paquet → même clé; un courriel différent ou un autre ordre → autre clé", () => {
    const paquet = [courriel("un@exemple.com"), courriel("deux@exemple.com")];
    expect(cleIdempotenceContenu("communication-0", paquet)).toBe(cleIdempotenceContenu("communication-0", [...paquet]));
    expect(cleIdempotenceContenu("communication-0", paquet)).not.toBe(
      cleIdempotenceContenu("communication-0", [courriel("un@exemple.com"), courriel("trois@exemple.com")]),
    );
    expect(cleIdempotenceContenu("communication-0", paquet)).not.toBe(
      cleIdempotenceContenu("communication-0", [...paquet].reverse()),
    );
  });

  it("un paquet d'un seul courriel n'a pas la clé de ce courriel envoyé seul", () => {
    const seul = courriel("un@exemple.com");
    expect(cleIdempotenceContenu("c", [seul])).not.toBe(cleIdempotenceContenu("c", seul));
  });
});
