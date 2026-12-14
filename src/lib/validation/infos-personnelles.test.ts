import { describe, expect, it } from "vitest";
import { validerInfosPersonnelles } from "@/lib/validation/infos-personnelles";

const valides = { prenom: "Mammy", nom: "McBee", telephone: "819 555 0123" };

describe("validerInfosPersonnelles", () => {
  it("accepte et normalise le prénom, le nom et le téléphone", () => {
    const resultat = validerInfosPersonnelles({ prenom: "  Marie   Ève ", nom: " Tremblay ", telephone: "(819) 555-0123" });
    expect(resultat).toEqual({
      succes: true,
      infos: { prenom: "Marie Ève", nom: "Tremblay", telephone: "819-555-0123" },
    });
  });

  it("accepte un téléphone vide ou absent (facultatif) et l'enregistre comme null", () => {
    for (const telephone of ["", "   ", undefined]) {
      const resultat = validerInfosPersonnelles({ ...valides, telephone });
      expect(resultat.succes && resultat.infos.telephone).toBeNull();
    }
  });

  it("refuse un prénom ou un nom vide avec un message par champ", () => {
    const resultat = validerInfosPersonnelles({ ...valides, prenom: "  ", nom: "" });
    expect(resultat.succes).toBe(false);
    if (resultat.succes) return;
    expect(resultat.erreurs.prenom).toEqual(["Le prénom est requis."]);
    expect(resultat.erreurs.nom).toEqual(["Le nom est requis."]);
  });

  it.each(["555-0123", "819-555-01234", "819-ABC-0123"])("refuse le téléphone « %s »", (telephone) => {
    const resultat = validerInfosPersonnelles({ ...valides, telephone });
    expect(resultat.succes).toBe(false);
    if (resultat.succes) return;
    expect(resultat.erreurs.telephone).toEqual(["Le téléphone doit contenir 10 chiffres (ex. 819-555-0123)."]);
  });

  it("refuse un prénom de plus de 50 caractères", () => {
    const resultat = validerInfosPersonnelles({ ...valides, prenom: "a".repeat(51) });
    expect(resultat.succes).toBe(false);
  });

  it("lit un FormData", () => {
    const formData = new FormData();
    formData.set("prenom", "Mammy");
    formData.set("nom", "McBee");
    formData.set("telephone", "");
    expect(validerInfosPersonnelles(formData)).toEqual({
      succes: true,
      infos: { prenom: "Mammy", nom: "McBee", telephone: null },
    });
  });
});
