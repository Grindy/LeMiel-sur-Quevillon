import { describe, expect, it } from "vitest";
import {
  adresseApresSuppression,
  estVilleDeLivraison,
  MESSAGE_HORS_ZONE,
  normaliserCodePostal,
  normaliserTelephone,
  validerAdresse,
} from "@/lib/validation/adresse";

// Adresse valide de la maquette « Mon compte »
const adresse = {
  prenom: "Mammy",
  nom: "McBee",
  numeroCivique: "15",
  rue: "rue des Pommiers",
  ville: "Lebel-sur-Quévillon",
  codePostal: "J0Y 1X0",
  telephone: "819-555-0123",
};

const erreurs = (donnees: Record<string, unknown>) => {
  const resultat = validerAdresse(donnees);
  if (resultat.succes) throw new Error("L'adresse aurait dû être refusée");
  return resultat.erreurs;
};

describe("normaliserCodePostal (RM-03)", () => {
  it.each(["j0y1x0", "J0Y 1X0", "j0y 1x0", " J0Y1X0 ", "j0y   1x0"])("« %s » → « J0Y 1X0 »", (valeur) => {
    expect(normaliserCodePostal(valeur)).toBe("J0Y 1X0");
  });

  it.each(["12345", "J0Y1X", "J0Y-1X0", "0JY 1X0", ""])("« %s » n'est pas un code postal", (valeur) => {
    expect(normaliserCodePostal(valeur)).toBeNull();
  });
});

describe("estVilleDeLivraison", () => {
  it.each(["Lebel-sur-Quévillon", "lebel sur quevillon", "LEBEL-SUR-QUÉVILLON", " Lebel - sur - Quévillon "])(
    "« %s » est Lebel-sur-Quévillon",
    (ville) => expect(estVilleDeLivraison(ville)).toBe(true),
  );

  it.each(["Montréal", "Lebel", "Lebel-sur-Quévillon-Nord", "Quévillon"])("« %s » est refusée", (ville) => {
    expect(estVilleDeLivraison(ville)).toBe(false);
  });
});

describe("normaliserTelephone", () => {
  it.each(["819-555-0123", "(819) 555 0123", "819.555.0123", "8195550123", "+1 819 555-0123", "1-819-555-0123"])(
    "« %s » → « 819-555-0123 »",
    (valeur) => expect(normaliserTelephone(valeur)).toBe("819-555-0123"),
  );

  it.each(["555-0123", "819-555-01234", "2-819-555-0123", "819-555-0123 poste 2", "abc8195550123"])(
    "« %s » est refusé",
    (valeur) => expect(normaliserTelephone(valeur)).toBeNull(),
  );
});

describe("validerAdresse — US-06 et US-25", () => {
  it("adresse de Lebel-sur-Quévillon avec J0Y 1X0 → acceptée, forme à enregistrer", () => {
    expect(validerAdresse(adresse)).toEqual({
      succes: true,
      adresse: {
        prenom: "Mammy",
        nom: "McBee",
        ligne1: "15 rue des Pommiers",
        ville: "Lebel-sur-Quévillon",
        codePostal: "J0Y 1X0",
        telephone: "819-555-0123",
      },
    });
  });

  it("« j0y1x0 » accepté et enregistré « J0Y 1X0 »", () => {
    const resultat = validerAdresse({ ...adresse, codePostal: "j0y1x0" });
    expect(resultat.succes && resultat.adresse.codePostal).toBe("J0Y 1X0");
  });

  it("ville écrite autrement → acceptée et normalisée", () => {
    const resultat = validerAdresse({ ...adresse, ville: "lebel sur quevillon" });
    expect(resultat.succes && resultat.adresse.ville).toBe("Lebel-sur-Quévillon");
  });

  it("autre code postal → refusé avec le message hors zone", () => {
    expect(erreurs({ ...adresse, codePostal: "H2X 1Y4" }).codePostal).toEqual([MESSAGE_HORS_ZONE]);
  });

  it("autre ville → refusée avec le message hors zone", () => {
    expect(erreurs({ ...adresse, ville: "Montréal" }).ville).toEqual([MESSAGE_HORS_ZONE]);
  });

  it("code postal mal formé → message de format, pas le message hors zone", () => {
    expect(erreurs({ ...adresse, codePostal: "12345" }).codePostal).toEqual([
      "Le code postal est invalide (ex. J0Y 1X0).",
    ]);
  });
});

describe("validerAdresse — destinataire et téléphone facultatif", () => {
  it("adresse sans téléphone (champ vide ou absent) → acceptée, téléphone null", () => {
    const vide = validerAdresse({ ...adresse, telephone: "  " });
    expect(vide.succes && vide.adresse.telephone).toBeNull();

    const { telephone, ...sansTelephone } = adresse;
    void telephone;
    const absent = validerAdresse(sansTelephone);
    expect(absent.succes && absent.adresse.telephone).toBeNull();
  });

  it("téléphone saisi qui n'a pas 10 chiffres → refusé", () => {
    expect(erreurs({ ...adresse, telephone: "555-0123" }).telephone).toEqual([
      "Le téléphone doit contenir 10 chiffres (ex. 819-555-0123).",
    ]);
  });

  it("prénom ou nom du destinataire vide → refusé", () => {
    const resultat = erreurs({ ...adresse, prenom: "   ", nom: "" });
    expect(resultat.prenom).toEqual(["Le prénom est requis."]);
    expect(resultat.nom).toEqual(["Le nom est requis."]);
  });

  it("espaces superflus retirés", () => {
    const resultat = validerAdresse({ ...adresse, prenom: "  Mammy ", rue: " rue   des  Pommiers " });
    expect(resultat.succes && resultat.adresse.prenom).toBe("Mammy");
    expect(resultat.succes && resultat.adresse.ligne1).toBe("15 rue des Pommiers");
  });
});

describe("validerAdresse — numéro civique", () => {
  it.each([
    ["15", "15 rue des Pommiers"],
    ["15a", "15A rue des Pommiers"],
    ["1234-B", "1234-B rue des Pommiers"],
  ])("« %s » → ligne1 « %s »", (numeroCivique, ligne1) => {
    const resultat = validerAdresse({ ...adresse, numeroCivique });
    expect(resultat.succes && resultat.adresse.ligne1).toBe(ligne1);
  });

  it.each(["15 B", "A15", "quinze", "15AB"])("« %s » est refusé", (numeroCivique) => {
    expect(erreurs({ ...adresse, numeroCivique }).numeroCivique).toBeDefined();
  });
});

describe("validerAdresse — champs manquants et longueurs", () => {
  it("formulaire vide → une erreur par champ requis, accordée", () => {
    expect(erreurs({})).toEqual({
      prenom: ["Le prénom est requis."],
      nom: ["Le nom est requis."],
      numeroCivique: ["Le numéro civique est requis."],
      rue: ["La rue est requise."],
      ville: ["La ville est requise."],
      codePostal: ["Le code postal est requis."],
    });
  });

  it("prénom trop long → refusé", () => {
    expect(erreurs({ ...adresse, prenom: "x".repeat(51) }).prenom).toEqual([
      "Le prénom ne doit pas dépasser 50 caractères.",
    ]);
  });

  it("accepte un FormData (server action)", () => {
    const formData = new FormData();
    for (const [cle, valeur] of Object.entries(adresse)) formData.append(cle, valeur);
    expect(validerAdresse(formData).succes).toBe(true);
  });
});

describe("adresseApresSuppression (US-25)", () => {
  const adresseDu = (id: string, jour: number) => ({ id, creeLe: new Date(2026, 11, jour) });

  it("choisit l'adresse restante la plus récente", () => {
    expect(adresseApresSuppression([adresseDu("a", 1), adresseDu("c", 5), adresseDu("b", 3)])).toBe("c");
  });

  it("garde l'unique adresse restante", () => {
    expect(adresseApresSuppression([adresseDu("a", 1)])).toBe("a");
  });

  it("renvoie null s'il ne reste aucune adresse", () => {
    expect(adresseApresSuppression([])).toBeNull();
  });
});
