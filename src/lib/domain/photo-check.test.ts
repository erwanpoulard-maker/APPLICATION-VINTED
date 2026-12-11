import { describe, expect, it } from "vitest";
import { checkPhotos, isGarmentCategory, photoCheckSentence } from "./photo-check";

const base = { defects: 0, sizeLabel: null, categoryKey: "h.vet.jeans", complete: false };

describe("photos à compléter", () => {
  it("signale les vues manquantes d'un jean à 3 photos", () => {
    const c = checkPhotos({ ...base, views: ["ensemble", "etiquette_taille", "etiquette_marque"] });
    expect(c.needsWork).toBe(true);
    expect(c.missing).toEqual(["le dos"]);
    expect(c.few).toBe(true);
    expect(photoCheckSentence(c)).toBe("Il manque le dos, seulement 3 photos");
  });

  it("ne dit rien quand tout y est", () => {
    const c = checkPhotos({ ...base, views: ["ensemble", "dos", "etiquette_marque", "etiquette_taille", "detail"] });
    expect(c.needsWork).toBe(false);
    expect(photoCheckSentence(c)).toBe("");
  });

  it("accepte l'étiquette cuir d'un jean qui porte aussi la taille", () => {
    const c = checkPhotos({ ...base, sizeLabel: "W32/L34", views: ["ensemble", "dos", "etiquette_marque", "detail"] });
    expect(c.missing).toEqual([]);
  });

  it("demande un gros plan quand un défaut est noté", () => {
    const c = checkPhotos({ ...base, defects: 1, views: ["porte", "dos", "etiquette_marque", "etiquette_taille"] });
    expect(c.missing).toEqual(["un gros plan du défaut"]);
  });

  it("n'exige ni dos ni étiquette pour des chaussures", () => {
    expect(isGarmentCategory("f.chaussures.baskets")).toBe(false);
    const c = checkPhotos({ ...base, categoryKey: "f.chaussures.baskets", views: ["ensemble", "detail", "detail", "detail"] });
    expect(c.needsWork).toBe(false);
  });

  it("sans analyse, ne juge que le nombre", () => {
    const c = checkPhotos({ ...base, views: [null, null, null, null, null] });
    expect(c.analysed).toBe(false);
    expect(c.needsWork).toBe(false);
    expect(checkPhotos({ ...base, views: [null, null] }).needsWork).toBe(true);
  });

  it("« C'est bon comme ça » fait taire le signalement", () => {
    const c = checkPhotos({ ...base, complete: true, views: ["ensemble"] });
    expect(c.needsWork).toBe(false);
    expect(c.forced).toBe(true);
  });

  it("liste plusieurs manques en français", () => {
    const c = checkPhotos({ ...base, views: ["detail", "detail", "detail", "detail"] });
    expect(photoCheckSentence(c)).toBe("Il manque la vue d’ensemble, le dos, l’étiquette de marque et l’étiquette de taille");
  });
});
