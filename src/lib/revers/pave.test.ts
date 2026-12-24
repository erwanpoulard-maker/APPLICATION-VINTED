import { describe, expect, it } from "vitest";
import { pave } from "./pave";

describe("pave", () => {
  it("donne à chaque article une surface proportionnelle à son prix", () => {
    const cases = pave([{ valeur: 3000 }, { valeur: 1500 }, { valeur: 1000 }, { valeur: 500 }], 2);
    expect(cases).toHaveLength(4);
    for (const c of cases) expect(c.w * c.h).toBeCloseTo((c.a.valeur / 6000) * 10_000, 5);
  });
  it("reste dans le cadre", () => {
    for (const c of pave(Array.from({ length: 23 }, (_, i) => ({ valeur: 40 - i })), 0.8)) {
      expect(c.x).toBeGreaterThanOrEqual(0);
      expect(c.x + c.w).toBeLessThanOrEqual(100.0001);
      expect(c.y + c.h).toBeLessThanOrEqual(100.0001);
    }
  });
  it("ne casse ni sans article ni avec des prix à zéro", () => {
    expect(pave([], 1)).toEqual([]);
    expect(pave([{ valeur: 0 }, { valeur: 0 }], 1).every((c) => Number.isFinite(c.w))).toBe(true);
  });
});
