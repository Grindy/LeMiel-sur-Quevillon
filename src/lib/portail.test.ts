import { describe, expect, it } from "vitest";
import { adresseRetourPortail, estPageRetourPortail } from "@/lib/portail";

const ORIGINE = "https://lemiel.exemple.com";

describe("adresseRetourPortail (#81)", () => {
  it.each(["/amis-du-rucher", "/compte"])("page permise %s", (page) => {
    expect(estPageRetourPortail(page)).toBe(true);
    expect(adresseRetourPortail(ORIGINE, page)).toBe(`${ORIGINE}${page}`);
  });

  it.each([
    "https://pirate.exemple.com",
    "//pirate.exemple.com",
    "/compte/../admin",
    "/admin",
    "",
    undefined,
    42,
  ])("page refusée %s → /amis-du-rucher", (page) => {
    expect(estPageRetourPortail(page)).toBe(false);
    expect(adresseRetourPortail(ORIGINE, page)).toBe(`${ORIGINE}/amis-du-rucher`);
  });
});
