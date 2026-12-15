import { describe, expect, it } from "vitest";
import { estimateTopSize } from "./tops";
import { measuredSize } from "./measured";

describe("taille d'un haut d'après la largeur", () => {
  it("donne une lettre au milieu d'une plage", () => {
    expect(estimateTopSize("homme", 53)?.label).toBe("M");
    expect(estimateTopSize("femme", 46)?.label).toBe("S");
  });
  it("annonce deux tailles à la limite", () => {
    expect(estimateTopSize("homme", 51.8)?.label).toBe("S/M");
    expect(estimateTopSize("homme", 52.2)?.label).toBe("S/M");
  });
  it("ramène un tour complet à plat", () => {
    expect(estimateTopSize("homme", 106)?.label).toBe("M");
  });
  it("ne propose rien hors du repère", () => {
    expect(estimateTopSize("homme", 30)?.size).toBe("");
  });
});

describe("taille d'après les mesures", () => {
  it("propose une taille Vinted pour un pull femme sans taille", () => {
    const r = measuredSize(null, { categoryKey: "f.vet.hauts", brand: null, sizeLabel: null }, { aisselle_aisselle: 49 });
    expect(r?.proposed).toBe("M / 38 / 10");
    expect(r?.source).toMatch(/étiquette fait foi/);
  });
  it("ne remplace jamais une taille déjà saisie", () => {
    const r = measuredSize(null, { categoryKey: "h.vet.sweats", brand: null, sizeLabel: "L" }, { aisselle_aisselle: 53 });
    expect(r?.proposed).toBeNull();
    expect(r?.conflict).toMatch(/gardée/);
  });
});
