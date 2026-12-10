import { describe, expect, it } from "vitest";
import { estimateJeanSize, formatJeanSize, parseWrittenJeanSize, pickGuide, titleWithModel, type SizeGuideData } from "./jeans";

// Extrait du barème Levi's homme rangé en base (migration size_guides).
const men: SizeGuideData = {
  waist: [30, 31, 32, 33, 34].map((w) => ({ w, flat_cm: Math.round(w * 12.7) / 10, fr: String(w + 10 - ((w + 10) % 2)) })),
  inseam: [
    { l: 30, cm: 76.2 },
    { l: 32, cm: 81.3 },
    { l: 34, cm: 86.4 },
  ],
  fits: [
    { model: "512", fit: "slim taper", leg_opening_flat_cm: 16.2 },
    { model: "511", fit: "slim", leg_opening_flat_cm: 18.4 },
    { model: "501", fit: "droite", leg_opening_flat_cm: 20.3 },
    { model: "501", fit: "droite", leg_opening_flat_cm: 21.6 },
  ],
  fits_ref_w: 32,
};

describe("taille d'un jean d'après les mesures", () => {
  it("donne W, L et FR au format du vendeur", () => {
    const r = estimateJeanSize(men, { waistCm: 42, inseamCm: 86 });
    expect(r?.label).toBe("W33/L34 - 42FR");
  });

  it("cite les deux W quand la ceinture tombe entre deux tailles (exemple du guide : 40 cm)", () => {
    const r = estimateJeanSize(men, { waistCm: 40 });
    expect(r?.w).toEqual([31, 32]);
    expect(r?.label).toBe("W31/W32 - 40/42FR");
    expect(r?.notes.join(" ")).toMatch(/longueur totale/);
  });

  it("accepte un tour de taille complet", () => {
    expect(estimateJeanSize(men, { waistCm: 83.8 })?.w).toEqual([33]);
  });

  it("ne déduit jamais le L sans entrejambe, ni de taille sans mesure utile", () => {
    expect(estimateJeanSize(men, { waistCm: 40.6 })?.l).toBeNull();
    expect(estimateJeanSize(men, {})).toBeNull();
    expect(estimateJeanSize(men, { waistCm: 70 / 2 - 10 })).toBeNull();
  });

  it("propose un modèle seulement comme une piste, et seulement si c'est net", () => {
    const r = estimateJeanSize(men, { waistCm: 40.6, legOpeningCm: 18 }, { suggestModel: true });
    expect(r?.model?.model).toBe("511");
    expect(r?.model?.text).toMatch(/probable/);
    expect(estimateJeanSize(men, { waistCm: 40.6, legOpeningCm: 25 }, { suggestModel: true })?.model).toBeNull();
    expect(estimateJeanSize(men, { waistCm: 40.6, legOpeningCm: 18 })?.model).toBeNull();
  });

  it("n'invente pas de FR absent du barème", () => {
    const women: SizeGuideData = { waist: [{ w: 28, flat_cm: 35.6, fr: null }], inseam: [] };
    expect(estimateJeanSize(women, { waistCm: 35.6 })?.label).toBe("W28");
  });
});

describe("outils", () => {
  it("lit une taille d'étiquette", () => {
    expect(parseWrittenJeanSize("W32 L34")).toEqual({ w: 32, l: 34 });
    expect(parseWrittenJeanSize("W32/L34 - 42FR")).toEqual({ w: 32, l: 34 });
    expect(parseWrittenJeanSize("W32")).toEqual({ w: 32, l: null });
    expect(parseWrittenJeanSize("M / 38 / 10")).toBeNull();
  });
  it("formate", () => expect(formatJeanSize([32], null, null)).toBe("W32"));
  it("choisit le barème de la marque, sinon celui de repli", () => {
    const g = [{ brand: "Levi's", garment: "jean", audience: "homme", data: men }];
    expect(pickGuide(g, "LEVI’S", "homme")?.sameBrand).toBe(true);
    expect(pickGuide(g, "Diesel", "homme")?.sameBrand).toBe(false);
    expect(pickGuide(g, "Levi's", "femme")).toBeNull();
  });
  it("ajoute le modèle confirmé dans le titre", () => {
    expect(titleWithModel("Jean Levi's coupe droite bleu", "Levi's", "501")).toBe("Jean Levi's 501 coupe droite bleu");
    expect(titleWithModel("Jean Levi's 501 bleu", "Levi's", "501")).toBe("Jean Levi's 501 bleu");
  });
});
