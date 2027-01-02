import { describe, expect, it } from "vitest";
import { isUsedCondition, orderedSize, readCaptures, readFacts, readGemini, toCheck, writeImages } from "./listing";

const facts = { material: "100 % coton", dimensions: null, sizes: null, color: null, features: [] };
const seen = { material: null, size: "M", brand: null, title: "Pull col roulé beige" };

describe("du produit à l'annonce", () => {
  it("n'accepte que les états d'occasion", () => {
    expect(isUsedCondition("tres_bon")).toBe(true);
    expect(isUsedCondition("neuf")).toBe(false);
  });
  it("demande de vérifier ce que seul Temu affirme", () => {
    expect(toCheck(facts, seen, null)[0]).toContain("à confirmer sur l’étiquette");
    expect(toCheck(facts, { ...seen, material: "100% coton" }, null)).toEqual([]);
    expect(toCheck(facts, { ...seen, material: "100 % polyester" }, null)[0]).toContain("Gardez celle de l’étiquette");
  });
  it("signale une marque et une taille non lue", () => {
    expect(toCheck(null, { ...seen, brand: "Nike" }, null)[0]).toContain("copie");
    expect(toCheck(null, { ...seen, size: null }, "M")[0]).toContain("« M »");
  });
  it("lit les données rangées sans leur faire confiance", () => {
    expect(readCaptures([{ path: "a", sha: "b" }, null, { path: 3 }])).toEqual([{ path: "a", sha: "b" }]);
    expect(readCaptures("x")).toEqual([]);
    expect(readFacts({ features: [] })).toBeNull();
    expect(orderedSize({ Couleur: "Noir", Taille: "M" })).toBe("M");
  });
  it("range les captures et les images de Gemini ensemble, sans les mélanger", () => {
    const rangees = writeImages([{ path: "c", sha: "1" }], [{ path: "g", sha: "2" }]);
    expect(rangees).toEqual([{ path: "c", sha: "1" }, { path: "g", sha: "2", gemini: true }]);
    expect(readCaptures(rangees)).toEqual([{ path: "c", sha: "1" }]);
    expect(readGemini(rangees)).toEqual([{ path: "g", sha: "2" }]);
  });
});
