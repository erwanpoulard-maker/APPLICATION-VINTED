import { describe, expect, it } from "vitest";
import { demandFromFavs, readSnapshot, summarize } from "./vinted";

const item = (price: string, favs: number, condition: string, id = price + condition + favs) => ({ id, price, favs, condition });

describe("readSnapshot", () => {
  it("lit le nouveau format", () => {
    const s = readSnapshot({ query: "lampe", at: 1, items: [item("12,00 €", 3, "Très bon état", "123")] })!;
    expect(s.items[0]).toEqual({ id: "123", price: 1200, favs: 3, condition: "Très bon état" });
  });
  it("lit l'ancien format (prix seuls)", () => {
    expect(readSnapshot({ query: "lampe", prices: ["10 €", "x", "12 €"] })!.items.map((i) => i.price)).toEqual([1000, 1200]);
  });
  it("refuse le vide", () => {
    expect(readSnapshot({ query: "", prices: ["10 €"] })).toBeNull();
    expect(readSnapshot(null)).toBeNull();
  });
});

describe("summarize", () => {
  it("prix d'occasion d'abord, part du neuf, favoris", () => {
    const items = [
      ...["10", "11", "12", "13", "14"].map((p) => item(`${p} €`, 4, "Bon état")),
      item("30 €", 0, "Neuf avec étiquette"),
      item("32 €", 2, "Neuf sans étiquette"),
    ];
    const s = summarize({ query: "q", at: 1, items: readSnapshot({ query: "q", items })!.items });
    expect(s.typicalCents).toBe(1200);
    expect(s.usedCount).toBe(5);
    expect(s.newShare).toBeCloseTo(2 / 7);
    expect(s.favAvg).toBe(4);
    expect(s.demand).toBe(3);
  });
  it("demande d'après les favoris", () => {
    expect(demandFromFavs(0.2)).toBe(1);
    expect(demandFromFavs(9)).toBe(4);
    expect(demandFromFavs(25)).toBe(5);
    expect(demandFromFavs(null)).toBeNull();
  });
});
