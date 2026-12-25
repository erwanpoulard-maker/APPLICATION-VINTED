import { describe, expect, it } from "vitest";
import { beneficeNet, compter, compteVide } from "./benefice";

describe("bénéfice net d'une vente", () => {
  it("retire l'achat, les frais et l'envoi", () => {
    expect(beneficeNet({ saleCents: 2200, purchaseCents: 400, feesCents: 30, shippingCents: 150 })).toBe(1620);
  });
  it("peut être une perte", () => {
    expect(beneficeNet({ saleCents: 300, purchaseCents: 400, feesCents: 30 })).toBe(-130);
  });
  it("un achat à 0 € est connu, un achat vide ne l'est pas", () => {
    expect(beneficeNet({ saleCents: 1000, purchaseCents: 0 })).toBe(1000);
    expect(beneficeNet({ saleCents: 1000, purchaseCents: null })).toBeNull();
  });
});

describe("compte de plusieurs ventes", () => {
  it("les lignes s'additionnent jusqu'au bénéfice, ventes sans prix d'achat à part", () => {
    const c = compteVide();
    compter(c, { saleCents: 2200, purchaseCents: 400, feesCents: 30, shippingCents: 150 });
    compter(c, { saleCents: 1500, purchaseCents: 500, feesCents: 30 });
    compter(c, { saleCents: 1000, purchaseCents: null, feesCents: 30 });
    expect(c).toEqual({ count: 3, revenue: 4700, purchases: 900, fees: 60, shipping: 150, profit: 2590, missingPurchase: 1, missingRevenue: 1000 });
    expect(c.revenue - c.missingRevenue - c.purchases - c.fees - c.shipping).toBe(c.profit);
  });
});
