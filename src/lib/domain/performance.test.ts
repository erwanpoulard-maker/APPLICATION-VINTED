import { describe, expect, it } from "vitest";
import { analyzeListing, groupStats, parseCount, stockAges } from "./performance";

const now = Date.parse("2026-12-15T12:00:00Z");
const ago = (d: number) => new Date(now - d * 24 * 3600 * 1000).toISOString();

describe("analyzeListing", () => {
  it("attend 3 jours avant de juger", () => {
    expect(analyzeListing({ listedAt: ago(1), snapshots: [{ date: "2026-12-15", views: 2, favorites: 0 }], nowMs: now }).verdict.kind).toBe("trop_tot");
  });
  it("demande les chiffres s'il n'y en a pas", () => {
    expect(analyzeListing({ listedAt: ago(10), snapshots: [], nowMs: now }).verdict.kind).toBe("a_saisir");
  });
  it("repère les favoris qui hésitent", () => {
    expect(analyzeListing({ listedAt: ago(10), snapshots: [{ date: "2026-12-15", views: 40, favorites: 4 }], nowMs: now }).verdict.kind).toBe("hesitent");
  });
  it("vue mais pas aimée", () => {
    const p = analyzeListing({ listedAt: ago(10), snapshots: [{ date: "2026-12-15", views: 120, favorites: 1 }], nowMs: now });
    expect(p.verdict.kind).toBe("pas_aimee");
    expect(p.favRate).toBe(0.8);
  });
  it("peu vue après une semaine", () => {
    expect(analyzeListing({ listedAt: ago(9), snapshots: [{ date: "2026-12-15", views: 12, favorites: 0 }], nowMs: now }).verdict.kind).toBe("peu_vue");
  });
  it("calcule les vues par jour entre deux relevés", () => {
    const p = analyzeListing({
      listedAt: ago(10),
      snapshots: [
        { date: "2026-12-15", views: 50, favorites: 1 },
        { date: "2026-12-11", views: 30, favorites: 1 },
      ],
      nowMs: now,
    });
    expect(p.views).toBe(50);
    expect(p.viewsPerDay).toBe(5);
    expect(p.verdict.kind).toBe("ca_vit");
  });
});

describe("parseCount", () => {
  it("lit les nombres avec espaces", () => {
    expect(parseCount("1 234")).toBe(1234);
    expect(parseCount("")).toBeNull();
    expect(parseCount("abc")).toBeUndefined();
  });
});

describe("groupStats", () => {
  it("regroupe par marque avec bénéfice, délai et taux de vente", () => {
    const g = groupStats(
      [
        { brand: "Levi's", category: "Jeans", saleCents: 3000, purchaseCents: 1000, feesCents: 30, shippingCents: 70, listedAt: ago(20), soldAt: ago(10) },
        { brand: "Levi's", category: "Jeans", saleCents: 2000, purchaseCents: null, listedAt: ago(6), soldAt: ago(2) },
        { brand: null, category: "Pulls", saleCents: 1000, purchaseCents: 500, listedAt: null, soldAt: ago(1) },
      ],
      [{ brand: "Levi's", category: "Jeans", purchaseCents: 800, listedAt: ago(3) }],
      "brand",
    );
    expect(g[0]).toMatchObject({ name: "Levi's", sold: 2, inStock: 1, revenueCents: 5000, profitCents: 1900, unknownCost: 1, avgDaysToSell: 7, sellThrough: 67, stockCostCents: 800 });
    expect(g[1].name).toBe("Sans marque");
  });
});

describe("stockAges", () => {
  it("range le stock par ancienneté", () => {
    const a = stockAges(
      [
        { brand: null, category: null, purchaseCents: 500, listedAt: ago(3) },
        { brand: null, category: null, purchaseCents: 700, listedAt: ago(100) },
      ],
      now,
    );
    expect(a[0].count).toBe(1);
    expect(a[3]).toMatchObject({ count: 1, costCents: 700 });
  });
});
