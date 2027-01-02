import { describe, expect, it } from "vitest";
import { brandRisk, normalizeQuery, parsePriceToCents, temuGoodsId, typicalPrice } from "./margin";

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
