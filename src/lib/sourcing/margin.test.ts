import { describe, expect, it } from "vitest";
import { brandRisk, computeMargin, parsePriceToCents, scoreOf, temuGoodsId, typicalPrice, normalizeQuery } from "./margin";

describe("typicalPrice", () => {
  it("prend la médiane", () => {
    expect(typicalPrice([1000, 2000, 3000])).toBe(2000);
    expect(typicalPrice([1000, 2000])).toBe(1500);
    expect(typicalPrice([])).toBeNull();
  });
  it("ignore les extrêmes quand il y a assez d'annonces", () => {
    const prices = [100, 1000, 1000, 1100, 1200, 1200, 1300, 1400, 1500, 99900];
    expect(typicalPrice(prices)).toBe(1200);
  });
});

describe("computeMargin", () => {
  it("bénéfice = revente - achat - emballage", () => {
    const r = computeMargin({ temuPriceCents: 500, resaleCents: 1500, demand: 4 });
    expect(r.profitCents).toBe(970);
    expect(r.saleSource).toBe("estimation");
    expect(r.verdict).toBe("acheter");
  });
  it("préfère le relevé Vinted (avec décote d'offre) dès 5 annonces", () => {
    const r = computeMargin({ temuPriceCents: 500, resaleCents: 3000, vintedPricesCents: [1000, 1000, 1000, 1000, 1000] });
    expect(r.saleSource).toBe("vinted");
    expect(r.saleCents).toBe(850);
  });
  it("garde l'estimation si le relevé est trop maigre", () => {
    expect(computeMargin({ temuPriceCents: 500, resaleCents: 3000, vintedPricesCents: [1000] }).saleSource).toBe("estimation");
  });
  it("à éviter si interdit ou à perte", () => {
    expect(computeMargin({ temuPriceCents: 500, resaleCents: 5000, riskLevel: "interdit" }).verdict).toBe("eviter");
    expect(computeMargin({ temuPriceCents: 1500, resaleCents: 1000 }).verdict).toBe("eviter");
  });
  it("à tester quand le bénéfice est petit", () => {
    expect(computeMargin({ temuPriceCents: 500, resaleCents: 900, demand: 5 }).verdict).toBe("tester");
  });
  it("sans prix, pas de calcul", () => {
    expect(computeMargin({ temuPriceCents: null, resaleCents: 1000 }).profitCents).toBeNull();
  });
});

describe("scoreOf", () => {
  const base = { profitCents: 1000, roi: 1, saleCents: 2000, demand: 3, quality: 5, shippingSize: "petit" as const, risk: "ok" as const };
  it("reste entre 0 et 100", () => {
    expect(scoreOf({ ...base, profitCents: 100000, roi: 10, demand: 5, quality: 10 })).toBe(100);
    expect(scoreOf({ ...base, profitCents: -5 })).toBe(0);
    expect(scoreOf({ ...base, risk: "interdit" })).toBe(0);
  });
  it("pénalise « attention »", () => {
    expect(scoreOf({ ...base, risk: "attention" })).toBeLessThan(scoreOf(base));
  });
  it("récompense la qualité, la zone 15-30 € et le petit colis", () => {
    expect(scoreOf({ ...base, quality: 9 })).toBeGreaterThan(scoreOf({ ...base, quality: 2 }));
    expect(scoreOf(base)).toBeGreaterThan(scoreOf({ ...base, saleCents: 9000 }));
    expect(scoreOf(base)).toBeGreaterThan(scoreOf({ ...base, shippingSize: "grand" }));
  });
});

describe("verdict et qualité", () => {
  it("une qualité trop basse ne passe pas en « à acheter »", () => {
    expect(computeMargin({ temuPriceCents: 500, resaleCents: 1500, demand: 4, quality: 2 }).verdict).toBe("tester");
  });
});

describe("brandRisk", () => {
  it("repère les marques copiées", () => {
    expect(brandRisk("Sweat style Nike homme")).toBe("nike");
    expect(brandRisk("Gourde type Stanley 1,2 L")).toBe("stanley");
    expect(brandRisk("Lampe LED de chevet tactile")).toBeNull();
    expect(brandRisk("Pantalon cargo sniker")).toBeNull();
  });
});

describe("lectures", () => {
  it("prix", () => {
    expect(parsePriceToCents("12,99 €")).toBe(1299);
    expect(parsePriceToCents("€3.5")).toBe(350);
    expect(parsePriceToCents(7)).toBe(700);
    expect(parsePriceToCents("gratuit")).toBeNull();
  });
  it("numéro produit Temu", () => {
    expect(temuGoodsId("https://www.temu.com/fr/lampe-led-g-601099512345678.html?x=1")).toBe("601099512345678");
    expect(temuGoodsId("https://www.temu.com/goods.html?goods_id=601099512345678")).toBe("601099512345678");
    expect(temuGoodsId("https://www.temu.com/fr")).toBeNull();
  });
  it("recherche normalisée", () => {
    expect(normalizeQuery("  Lampe LED  tactile, chevet ")).toBe("lampe led tactile chevet");
  });
});
