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

describe("taille progressive", () => {
  const guides = [
    {
      brand: "*",
      garment: "jean",
      audience: "homme",
      data: {
        waist: [32, 33, 34].map((w) => ({ w, flat_cm: Math.round(w * 12.7) / 10, fr: String(w + 10 - ((w + 10) % 2)) })),
        inseam: [
          { l: 30, cm: 76.2 },
          { l: 32, cm: 81.3 },
          { l: 34, cm: 86.4 },
        ],
      },
    },
  ];
  const jean = { categoryKey: "h.vet.jeans.jeans_coupe_droite", brand: "Levi's", sizeLabel: null };

  it("jean : la ceinture seule donne une taille approximative, pas remplie seule", () => {
    const r = measuredSize(guides, jean, { tour_taille: 42 });
    expect(r).toMatchObject({ label: "W33 - 42FR", precise: false, autoFill: false });
    expect(r?.missing.join()).toMatch(/entrejambe/);
  });
  it("jean : la longueur totale approche le L", () => {
    const r = measuredSize(guides, jean, { tour_taille: 42, longueur: 114 });
    expect(r).toMatchObject({ label: "W33/L34 - 42FR", precise: false });
  });
  it("jean : ceinture + entrejambe = taille sûre, remplie seule", () => {
    expect(measuredSize(guides, jean, { tour_taille: 42, entrejambe: 86 })).toMatchObject({ label: "W33/L34 - 42FR", precise: true, autoFill: true });
  });
  it("haut : largeur seule approximative, largeur + épaules + longueur qui concordent = sûre", () => {
    const sweat = { categoryKey: "h.vet.sweats", brand: null, sizeLabel: null };
    expect(measuredSize(null, sweat, { aisselle_aisselle: 53 })).toMatchObject({ precise: false, autoFill: false, proposed: "M" });
    expect(measuredSize(null, sweat, { aisselle_aisselle: 53, epaules: 46, longueur: 71 })).toMatchObject({ precise: true, autoFill: true });
    expect(measuredSize(null, sweat, { aisselle_aisselle: 53, epaules: 50, longueur: 71 })?.precise).toBe(false);
  });
  it("une taille d'étiquette n'est jamais remplacée", () => {
    const r = measuredSize(null, { categoryKey: "h.vet.sweats", brand: null, sizeLabel: "L" }, { aisselle_aisselle: 53, epaules: 46, longueur: 71 });
    expect(r).toMatchObject({ autoFill: false, proposed: null });
  });
});
