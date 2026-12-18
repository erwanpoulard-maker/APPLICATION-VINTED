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
  it("reste entre 0 et 100", () => {
    expect(scoreOf(100000, 10, 5, "ok")).toBe(100);
    expect(scoreOf(-5, 1, 5, "ok")).toBe(0);
    expect(scoreOf(1000, 1, 3, "interdit")).toBe(0);
  });
  it("pénalise « attention »", () => {
    expect(scoreOf(1000, 1, 3, "attention")).toBeLessThan(scoreOf(1000, 1, 3, "ok"));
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
