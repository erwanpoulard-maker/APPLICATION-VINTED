import { describe, expect, it } from "vitest";
import { checkPhotos, isGarmentCategory, photoCheckSentence } from "./photo-check";

const base = { defects: 0, sizeLabel: null, categoryKey: "h.vet.jeans", complete: false };

describe("photos à compléter", () => {
  it("3 photos avec le vêtement en entier : rien à redire", () => {
    const c = checkPhotos({ ...base, views: ["ensemble", "etiquette_taille", "etiquette_marque"] });
    expect(c.needsWork).toBe(false);
    expect(photoCheckSentence(c)).toBe("");
  });

  it("un jean sans photo en longueur est signalé", () => {
    const c = checkPhotos({ ...base, views: ["detail", "dos", "etiquette_marque"] });
    expect(c.needsWork).toBe(true);
    expect(photoCheckSentence(c)).toBe("Il manque une photo du pantalon en entier, en longueur");
  });

  it("un pull vu seulement de près est signalé", () => {
    const c = checkPhotos({ ...base, categoryKey: "h.vet.sweats.sweats", views: ["detail", "etiquette_marque"] });
    expect(c.missing).toEqual(["une photo du vêtement en entier"]);
  });

  it("le dos et les étiquettes ne bloquent plus", () => {
    expect(checkPhotos({ ...base, views: ["porte"] }).needsWork).toBe(false);
  });

  it("demande un gros plan quand un défaut est noté", () => {
    const c = checkPhotos({ ...base, defects: 1, views: ["porte", "dos"] });
    expect(c.missing).toEqual(["un gros plan du défaut"]);
  });

  it("chaussures : une vue d'ensemble suffit", () => {
    expect(isGarmentCategory("f.chaussures.baskets")).toBe(false);
    expect(checkPhotos({ ...base, categoryKey: "f.chaussures.baskets", views: ["ensemble", "detail"] }).needsWork).toBe(false);
  });

  it("sans analyse, ne signale rien, quel que soit le nombre de photos", () => {
    expect(checkPhotos({ ...base, views: [null, null] }).needsWork).toBe(false);
  });

  it("« C'est bon comme ça » fait taire le signalement", () => {
    const c = checkPhotos({ ...base, complete: true, views: ["detail"] });
    expect(c.needsWork).toBe(false);
    expect(c.forced).toBe(true);
  });
});
