import { describe, expect, it } from "vitest";
import { allCategories, guessCategory, matchSize, resolveCategory, sizesFor } from "./vinted";

describe("catalogue Vinted", () => {
  it("a des clés uniques et des chemins lisibles", () => {
    const all = allCategories();
    expect(new Set(all.map((c) => c.key)).size).toBe(all.length);
    expect(resolveCategory("f.vet.maillots.une_piece")?.path).toBe("Femmes > Vêtements > Maillots de bain > Une pièce");
  });

  it("hérite des tailles et des mesures", () => {
    const c = resolveCategory("f.vet.maillots.bikinis_et_tankinis")!;
    expect(c.sizes).toBe("femme_lettres");
    expect(c.measures).toContain("hanches");
    expect(resolveCategory("h.vet.jeans.jeans_slim")?.sizes).toBe("homme_jeans");
    expect(sizesFor("f.chaussures.baskets")).toContain("38,5");
  });

  it("devine la catégorie d'après la reconnaissance visuelle", () => {
    expect(guessCategory("maillot de bain une pièce", "femme")).toBe("f.vet.maillots.une_piece");
    expect(guessCategory("bikini", "femme")).toBe("f.vet.maillots.bikinis_et_tankinis");
    expect(guessCategory("short de bain", "homme")).toBe("h.vet.maillots.shorts_de_bain");
    expect(guessCategory("T-shirt", "homme")).toBe("h.vet.hauts.t_shirts");
    expect(guessCategory("t-shirt", null)).toBe("f.vet.hauts.t_shirts");
    expect(guessCategory("sweat à capuche", "homme")).toBe("h.vet.sweats.sweats_a_capuche");
    expect(guessCategory("veste en jean", "femme")).toBe("f.vet.manteaux.vestes_en_jean");
    expect(guessCategory("jean slim", "homme")).toBe("h.vet.jeans.autres_jeans");
    expect(guessCategory("pull jacquard", "homme")).toBe("h.vet.sweats.pulls");
    expect(guessCategory("objet", "homme")).toBeNull();
  });

  it("retrouve la taille Vinted à partir de l'étiquette", () => {
    expect(matchSize("f.vet.hauts.t_shirts", "M")).toBe("M / 38 / 10");
    expect(matchSize("f.vet.hauts.t_shirts", "38")).toBe("M / 38 / 10");
    expect(matchSize("h.vet.hauts.t_shirts", "xl")).toBe("XL");
    expect(matchSize("h.vet.jeans.jeans_slim", "W32 L34")).toBe("W32/L34");
    expect(matchSize("h.vet.jeans.jeans_slim", "32/34")).toBe("W32/L34");
    expect(matchSize("h.vet.jeans.jeans_slim", "32")).toBe("W32");
    expect(matchSize("e.filles.robes", "8 ans")).toBe("8 ans / 128 cm");
    expect(matchSize("e.filles.robes", "128")).toBe("8 ans / 128 cm");
    expect(matchSize("f.vet.hauts.t_shirts", "taille bizarre")).toBe("taille bizarre");
  });
});
