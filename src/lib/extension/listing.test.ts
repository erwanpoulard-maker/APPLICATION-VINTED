import { describe, expect, it } from "vitest";
import { categoryForVinted, categorySteps, materialsForVinted, priceForVinted, sizeForVinted, toExtensionListing } from "./listing";

describe("annonce pour l'extension", () => {
  it("écrit le prix comme on le tape dans Vinted", () => {
    expect(priceForVinted(1200)).toBe("12");
    expect(priceForVinted(1250)).toBe("12,50");
    expect(priceForVinted(1205)).toBe("12,05");
    expect(priceForVinted(null)).toBe("");
    expect(priceForVinted(0)).toBe("");
  });

  it("garde le chemin de catégorie avec un séparateur lisible", () => {
    expect(categoryForVinted("Femme > Jeans > Jeans droits")).toBe("Femme › Jeans › Jeans droits");
    expect(categoryForVinted("Homme / Pulls")).toBe("Homme › Pulls");
    expect(categoryForVinted(null)).toBe("");
    expect(categorySteps("Femme > Jeans > Jeans droits")).toEqual(["Femme", "Jeans", "Jeans droits"]);
  });

  it("nettoie les champs vides", () => {
    const l = toExtensionListing({ code: "A-0012", title: " Jean Levi's 501 ", description: "Très bon état\n", priceCents: 2500, brand: null, colors: ["Bleu", "Blanc", "Noir"] });
    expect(l.colors).toEqual(["Bleu", "Blanc"]);
    expect(l).toMatchObject({ code: "A-0012", title: "Jean Levi's 501", description: "Très bon état", price: "25", brand: "", size: "" });
  });
  it("écrit les tailles de jean comme les pastilles de Vinted", () => {
    expect(sizeForVinted("W33 - 42FR")).toBe("W33 | FR 42");
    expect(sizeForVinted("W33/L34 - 42FR")).toBe("W33 | FR 42");
    expect(sizeForVinted("XS / 34 / 6")).toBe("XS / 34 / 6");
    expect(sizeForVinted(null)).toBe("");
  });
  it("écrit la matière avec les noms de Vinted", () => {
    expect(materialsForVinted("100% coton")).toEqual(["Coton"]);
    expect(materialsForVinted("100 % Coton bio")).toEqual(["Coton"]);
    expect(materialsForVinted("20% polyester, 80% coton")).toEqual(["Coton", "Polyester"]);
    expect(materialsForVinted("98% coton 2% élasthanne")).toEqual(["Coton"]);
    expect(materialsForVinted("Laine et cachemire")).toEqual(["Laine", "Cachemire"]);
    expect(materialsForVinted("70% laine mérinos / 30% polyamide")).toEqual(["Mérinos", "Nylon"]);
    expect(materialsForVinted("Coton")).toEqual(["Coton"]);
    expect(materialsForVinted("")).toEqual([]);
    expect(toExtensionListing({ code: "A", title: "t", description: "", priceCents: 100, material: "100% coton" }).material).toBe("Coton");
  });
});
