import { describe, expect, it } from "vitest";
import { normalizeLocation, parseItemSearch } from "./item-search";

describe("parseItemSearch", () => {
  it("lit un numéro d'article sous toutes ses formes", () => {
    for (const q of ["12", "0012", "A-0012", "a-12", "A0012", "a 12", " A - 0012 "]) {
      expect(parseItemSearch(q)).toMatchObject({ kind: "number", number: 12 });
    }
  });

  it("lit l'adresse d'une étiquette scannée", () => {
    expect(parseItemSearch("https://application-vinted.vercel.app/articles/A-0007")).toMatchObject({ kind: "number", number: 7 });
  });

  it("garde un emplacement ou un mot comme texte", () => {
    expect(parseItemSearch("Bac 3")).toEqual({ kind: "text", text: "Bac 3" });
    expect(parseItemSearch("jean levi's")).toEqual({ kind: "text", text: "jean levi's" });
    expect(parseItemSearch("étagère (haut), gauche")).toEqual({ kind: "text", text: "étagère haut gauche" });
  });

  it("ignore une recherche vide", () => {
    expect(parseItemSearch("   ")).toEqual({ kind: "none" });
    expect(parseItemSearch(undefined)).toEqual({ kind: "none" });
    expect(parseItemSearch("***")).toEqual({ kind: "none" });
  });
});

describe("normalizeLocation", () => {
  it("nettoie les espaces et vide = rien", () => {
    expect(normalizeLocation("  Bac   3 ")).toBe("Bac 3");
    expect(normalizeLocation("   ")).toBeNull();
    expect(normalizeLocation("x".repeat(80))).toHaveLength(60);
  });
});
