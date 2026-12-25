import { describe, expect, it } from "vitest";
import { achatsCsv, dac7Progress, lotStats, parseItemNumbers, recettesCsv, splitCost, toCsv, totalsByMonth, type SaleRow } from "./books";

describe("lots fournisseur", () => {
  it("rentabilité avec le coût total du lot", () => {
    const s = lotStats(12000, [
      { status: "vendu", purchaseCents: null, saleCents: 2500 },
      { status: "expedie", purchaseCents: null, saleCents: 4000 },
      { status: "publie", purchaseCents: null, saleCents: null },
      { status: "retire", purchaseCents: null, saleCents: null },
    ]);
    expect(s).toMatchObject({ count: 4, sold: 2, inStock: 1, revenue: 6500, cost: 12000, profit: -5500, recoveredPct: 54 });
  });
  it("retire les frais payés sur les ventes", () => {
    expect(lotStats(1000, [{ status: "vendu", purchaseCents: null, saleCents: 1500, feesCents: 100 }])).toMatchObject({ fees: 100, profit: 400, recoveredPct: 140 });
  });
  it("sans coût total : somme des prix d'achat", () => {
    expect(lotStats(null, [{ status: "vendu", purchaseCents: 300, saleCents: 1500 }, { status: "pret", purchaseCents: 500, saleCents: null }]).cost).toBe(800);
  });
  it("répartit au centime près", () => {
    expect(splitCost(1000, 3)).toEqual([334, 333, 333]);
    expect(splitCost(1000, 0)).toEqual([]);
  });
  it("lit les numéros tapés à la main", () => {
    expect(parseItemNumbers("A-0010 à A-0012, A-0020")).toEqual([10, 11, 12, 20]);
    expect(parseItemNumbers("15-13 7 7")).toEqual([7, 13, 14, 15]);
    expect(parseItemNumbers("n'importe quoi")).toEqual([]);
  });
});

describe("livre des recettes", () => {
  const sales: SaleRow[] = [
    { soldAt: "2026-11-30T23:30:00Z", code: "A-0001", title: "Jean; Levi's", buyer: "marie_75", payment: "Vinted", amountCents: 2500, purchaseCents: 500, feesCents: 30, shippingCents: 100 },
    { soldAt: "2026-12-02T10:00:00Z", code: "A-0002", title: "Pull", buyer: null, payment: "Vinted", amountCents: 1850, purchaseCents: null, feesCents: 30, shippingCents: 0 },
  ];
  it("totaux par mois, dans le fuseau de Paris", () => {
    const t = totalsByMonth(sales);
    expect(t.map((m) => m.month)).toEqual(["2026-12"]);
    expect(t[0]).toMatchObject({ count: 2, revenue: 4350, profit: 1870, missingPurchase: 1 });
  });
  it("seuils DAC7", () => {
    expect(dac7Progress(sales).reached).toBe(false);
    expect(dac7Progress([{ ...sales[0], amountCents: 200_000 }]).reached).toBe(true);
  });
  it("export pour Excel : point-virgule, virgule décimale, guillemets si besoin", () => {
    const csv = recettesCsv(sales);
    expect(csv.startsWith("﻿Date;Référence")).toBe(true);
    expect(csv).toContain('01/12/2026;A-0001;"Jean; Levi\'s";marie_75;Vinted;25,00');
    expect(csv).toContain("02/12/2026;A-0002;Pull;;Vinted;18,50");
    expect(achatsCsv([{ date: "2026-12-01", reference: "PRL1", label: "Lot 40 pièces", supplier: "Grossiste", amountCents: 12000 }])).toContain("01/12/2026;PRL1;Lot 40 pièces;Grossiste;120,00");
  });
});

describe("export pour Excel", () => {
  it("garde en texte ce qu'Excel lirait comme une formule", () => {
    expect(toCsv([["=1+1", "+33 6", "@pseudo", "-cmd"]])).toContain("'=1+1;'+33 6;'@pseudo;'-cmd");
  });
  it("laisse les montants et les nombres intacts", () => {
    expect(toCsv([["-12,50", -3, "18,00", "Jean Levi's"]])).toContain("-12,50;-3;18,00;Jean Levi's");
  });
});
