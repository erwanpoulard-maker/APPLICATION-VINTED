import { describe, expect, it } from "vitest";
import { askingPriceCents, isUsedCondition, orderedSize, readCaptures, readFacts, toCheck } from "./listing";

const facts = { material: "100 % coton", dimensions: null, sizes: null, color: null, features: [] };
const seen = { material: null, size: "M", brand: null, title: "Pull col roulé beige" };

describe("du produit à l'annonce", () => {
  it("laisse de la place aux offres et arrondit à l'euro", () => {
    expect(askingPriceCents(1700)).toBe(2000);
    expect(askingPriceCents(null)).toBeNull();
    expect(askingPriceCents(0)).toBeNull();
  });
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
});
