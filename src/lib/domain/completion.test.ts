import { describe, expect, it } from "vitest";
import { completionGaps, suggestionsFor, type CompletionItem } from "./completion";

const base: CompletionItem = {
  title: "Jean Levi's 501 coupe droite bleu",
  categoryKey: "h.vet.jeans.jeans_coupe_droite",
  brand: "Levi's",
  color: "Bleu",
  material: "100 % coton",
  size: "W32 - 42FR",
  presentation: "Jean coupe droite, cinq poches.",
  description: null,
  condition: "tres_bon",
  priceCents: 2500,
  storage: "B3",
  measureCount: 3,
  photoCount: 5,
};

describe("articles à compléter", () => {
  it("un article complet n'a rien à demander", () => {
    expect(completionGaps(base)).toEqual({ ai: [], own: [] });
  });

  it("sépare ce que l'IA peut lire de ce qui reste au vendeur", () => {
    const gaps = completionGaps({ ...base, brand: null, color: "", condition: null, priceCents: null, storage: null, measureCount: 0 });
    expect(gaps.ai).toEqual(["marque", "couleur"]);
    expect(gaps.own).toEqual(["état", "prix", "bac", "mesures"]);
  });

  it("un titre égal à la catégorie est un titre par défaut", () => {
    expect(completionGaps({ ...base, title: "Jeans coupe droite" }).ai).toContain("titre");
  });

  it("une catégorie trop large est à préciser", () => {
    expect(completionGaps({ ...base, categoryKey: "h.vet.jeans" }).ai).toContain("catégorie");
  });
});

describe("propositions de l'IA", () => {
  const reading = {
    title: "Jean Levi's 501 droit bleu délavé",
    details: "Jean coupe droite, délavage clair.",
    brand: "Levi's",
    color: "Bleu",
    size: "W32",
    material: "Coton",
    categoryKey: "h.vet.jeans.jeans_coupe_droite",
  };

  it("ne coche jamais un champ déjà rempli", () => {
    const s = suggestionsFor(base, reading);
    expect(s.every((x) => !x.checked)).toBe(true);
    expect(s.map((x) => x.field)).toEqual(expect.arrayContaining(["titre", "matière", "présentation"]));
    expect(s.find((x) => x.field === "marque")).toBeUndefined();
  });

  it("coche les cases vides", () => {
    const s = suggestionsFor({ ...base, brand: null, material: null, title: null }, reading);
    expect(s.find((x) => x.field === "marque")?.checked).toBe(true);
    expect(s.find((x) => x.field === "matière")?.checked).toBe(true);
    expect(s.find((x) => x.field === "titre")?.checked).toBe(true);
  });

  it("précise une catégorie trop large, sans remplacer une catégorie choisie", () => {
    const wide = suggestionsFor({ ...base, categoryKey: "h.vet.jeans" }, reading).find((x) => x.field === "catégorie");
    expect(wide).toMatchObject({ checked: true, proposed: "h.vet.jeans.jeans_coupe_droite" });
    const other = suggestionsFor({ ...base, categoryKey: "h.vet.jeans.jeans_slim" }, reading).find((x) => x.field === "catégorie");
    expect(other?.checked).toBe(false);
  });

  it("ne propose jamais prix, bac ou mesures ; un état vide reçoit seulement « Très bon état »", () => {
    const s = suggestionsFor({ ...base, condition: null, priceCents: null, storage: null, measureCount: 0 }, reading);
    expect(s.some((x) => ["prix", "bac", "mesures"].includes(x.field))).toBe(false);
    expect(s.find((x) => x.field === "état")).toMatchObject({ proposed: "tres_bon", checked: true });
    expect(suggestionsFor({ ...base, condition: "bon" }, reading).find((x) => x.field === "état")).toBeUndefined();
  });
});

describe("taille lue hors liste Vinted", () => {
  it("n'est jamais cochée d'office", () => {
    const s = suggestionsFor(
      { ...base, size: null },
      { title: "x", details: null, brand: null, color: null, material: null, size: "XL", categoryKey: null },
    ).find((x) => x.field === "taille");
    expect(s?.checked).toBe(false);
    expect(s?.note).toMatch(/Vinted/);
  });
});

describe("taille de jean lue", () => {
  it("W et L de l'étiquette sont cochés", () => {
    const s = suggestionsFor(
      { ...base, size: null },
      { title: "x", details: null, brand: null, color: null, material: null, size: "W32 L34", categoryKey: null },
    ).find((x) => x.field === "taille");
    expect(s).toMatchObject({ checked: true, proposed: "W32/L34 - 42FR" });
  });
});
