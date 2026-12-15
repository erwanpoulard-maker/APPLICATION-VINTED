import { describe, expect, it } from "vitest";
import { bulkPrice, splitEvenly } from "./bulk-edit";

describe("bulkPrice", () => {
  it("baisse de 10 % arrondie à l'euro", () => expect(bulkPrice(2500, "baisser", 10, null)).toEqual({ next: 2300 }));
  it("monte de 20 %", () => expect(bulkPrice(1500, "monter", 20, null)).toEqual({ next: 1800 }));
  it("fixe un prix", () => expect(bulkPrice(null, "fixer", 1200, null)).toEqual({ next: 1200 }));
  it("ne passe pas sous le plancher", () => expect(bulkPrice(2000, "baisser", 30, 1500).skipped).toBe("sous_plancher"));
  it("ignore un article sans prix pour un pourcentage", () => expect(bulkPrice(null, "baisser", 10, null).skipped).toBe("sans_prix"));
  it("ignore un prix inchangé", () => expect(bulkPrice(1000, "baisser", 1, null).skipped).toBe("identique"));
});

describe("splitEvenly", () => {
  it("répartit au centime près", () => expect(splitEvenly(1000, 3)).toEqual([334, 333, 333]));
});
