import { describe, expect, it } from "vitest";
import { blendQuality, materialQuality, parseComposition, tierOf } from "./quality";

describe("parseComposition", () => {
  it("lit les pourcentages dans les deux sens", () => {
    expect(parseComposition("95% Polyester, 5% Élasthanne").map((f) => [f.label, f.share])).toEqual([["polyester", 95], ["élasthanne", 5]]);
    expect(parseComposition("Polyester 95% Elasthanne 5%").map((f) => f.share)).toEqual([95, 5]);
    expect(parseComposition("95 % polyester 5 % élasthanne").map((f) => f.label)).toEqual(["polyester", "élasthanne"]);
  });
  it("répartit quand il n'y a pas de pourcentage", () => {
    expect(parseComposition("Matière : ABS + silicone").map((f) => [f.label, f.share])).toEqual([["plastique ABS", 50], ["silicone", 50]]);
  });
  it("préfère le nom le plus précis", () => {
    expect(parseComposition("100% coton bio")[0].label).toBe("coton bio");
    expect(parseComposition("Cuir PU")[0].label).toBe("simili-cuir (PU)");
  });
  it("ne confond pas « pu » avec « pull »", () => {
    expect(parseComposition("pull en laine")[0].label).toBe("laine");
  });
  it("rien de connu", () => {
    expect(parseComposition("Taille unique")).toEqual([]);
    expect(materialQuality(null)).toBeNull();
  });
});

describe("materialQuality", () => {
  it("polyester = entrée de gamme, défaut annoncé", () => {
    const q = materialQuality("100% polyester")!;
    expect(q.tier).toBe("entree");
    expect(q.score).toBe(3);
    expect(q.summary).toMatch(/bouloche/);
  });
  it("l'élasthanne en petite quantité ne compte pas", () => {
    expect(materialQuality("95% coton, 5% élasthanne")!.score).toBe(6);
  });
  it("laine-cachemire = premium", () => {
    expect(materialQuality("70% laine 30% cachemire")!.tier).toBe("premium");
  });
  it("mélange coton-polyester = milieu", () => {
    expect(materialQuality("60% coton 40% polyester")!.tier).toBe("milieu");
  });
});

describe("blendQuality", () => {
  it("la composition pèse plus que l'avis de l'IA", () => {
    expect(blendQuality(3, 8)).toBe(5);
    expect(blendQuality(null, 7)).toBe(7);
    expect(blendQuality(6, null)).toBe(6);
  });
  it("niveaux", () => {
    expect(tierOf(2)).toBe("tres_bas");
    expect(tierOf(7.5)).toBe("premium");
  });
});
