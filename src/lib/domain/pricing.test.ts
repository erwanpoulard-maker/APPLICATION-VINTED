import { describe, expect, it } from "vitest";
import { adviseOffer, checkLevels, lowestPossibleOffer, resolveLevels, suggestLevels } from "./pricing";

describe("trois niveaux de prix", () => {
  it("offre la plus basse permise par Vinted : 40 % sous le prix affiché", () => {
    expect(lowestPossibleOffer(2000)).toBe(1200);
    expect(lowestPossibleOffer(2500)).toBe(1500);
  });

  it("propose un prix visé et un plancher arrondis à l'euro", () => {
    expect(suggestLevels(2000)).toEqual({ target: 1700, floor: 1400 });
    expect(suggestLevels(2500)).toEqual({ target: 2100, floor: 1800 });
  });

  it("le plancher proposé ne descend pas sous prix d'achat + marge", () => {
    expect(suggestLevels(2000, 1200, 500)).toEqual({ target: 1700, floor: 1700 });
    expect(suggestLevels(2000, 1800, 500)).toEqual({ target: 2000, floor: 2000 });
  });

  it("un plancher saisi sous la marge est remonté", () => {
    const r = resolveLevels({ listed: 2000, target: 1600, floor: 1000, purchase: 800, minMargin: 400 });
    expect(r.floor).toBe(1200);
    expect(r.floorSource).toBe("marge");
    expect(r.target).toBe(1600);
  });

  it("signale les incohérences", () => {
    expect(checkLevels({ listed: 2000, target: 2200 }).map((n) => n.tone)).toContain("erreur");
    expect(checkLevels({ listed: 2000, target: 1500, floor: 1600 })[0].text).toMatch(/plancher est plus haut que le prix visé/);
    expect(checkLevels({ listed: 2000, floor: 1000 })[0]).toMatchObject({ tone: "info" });
    expect(checkLevels({ listed: 2000, target: 1700, floor: 1400, purchase: 500, minMargin: 300 })).toEqual([]);
  });
});

describe("conseil face à une offre", () => {
  const levels = { listed: 2000, target: 1700, floor: 1400, purchase: 500 };

  it("accepte au prix visé ou plus", () => {
    const a = adviseOffer(1700, levels);
    expect(a.action).toBe("accepter");
    expect(a.net).toBe(1700);
    expect(a.profit).toBe(1200);
  });

  it("contre-offre entre le plancher et le prix visé", () => {
    const a = adviseOffer(1400, levels);
    expect(a.action).toBe("contre_offre");
    expect(a.counter).toBe(1600);
    expect(a.message).toContain("16 €");
  });

  it("accepte si l'écart est trop petit pour négocier", () => {
    expect(adviseOffer(1650, levels).action).toBe("accepter");
  });

  it("sous le plancher : contre-offre jamais sous le plancher", () => {
    const a = adviseOffer(1200, levels);
    expect(a.action).toBe("contre_offre");
    expect(a.counter).toBe(1500);
    expect(a.counter!).toBeGreaterThanOrEqual(1400);
  });

  it("repère une offre plus basse que la limite Vinted", () => {
    const a = adviseOffer(1000, levels);
    expect(a.belowVintedLimit).toBe(true);
    expect(a.counter).toBe(1400);
  });

  it("refuse quand le plancher est le prix affiché", () => {
    const a = adviseOffer(1800, { listed: 2000, floor: 2000 });
    expect(a.action).toBe("refuser");
  });

  it("sans prix visé ni plancher, utilise les valeurs par défaut", () => {
    const a = adviseOffer(1300, { listed: 2000 });
    expect(a.action).toBe("contre_offre");
    expect(a.counter).toBe(1500);
  });
});
