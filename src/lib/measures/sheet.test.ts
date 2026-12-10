import { describe, expect, it } from "vitest";
import { matchHeader, normalizeCode, parseCm, parseMeasureSheet } from "./sheet";

describe("tableau de mesures", () => {
  it("reconnaît les intitulés usuels", () => {
    expect(matchHeader("Article")).toBe("article");
    expect(matchHeader("N° article")).toBe("article");
    expect(matchHeader("Largeur aisselles (cm)")).toBe("aisselle_aisselle");
    expect(matchHeader("Longueur totale")).toBe("longueur");
    expect(matchHeader("Longueur manche")).toBe("manche");
    expect(matchHeader("Largeur cheville")).toBe("bas_jambe");
    expect(matchHeader("Largeur à la taille à plat")).toBe("tour_taille");
    expect(matchHeader("Entrejambe")).toBe("entrejambe");
    expect(matchHeader("Remarques")).toBeNull();
  });

  it("lit les numéros d'article et les centimètres", () => {
    expect(normalizeCode("A-0012")).toBe("A-0012");
    expect(normalizeCode("a12")).toBe("A-0012");
    expect(normalizeCode(7)).toBe("A-0007");
    expect(normalizeCode("pull")).toBeNull();
    expect(parseCm("52,5")).toBe(52.5);
    expect(parseCm("43 cm")).toBe(43);
    expect(parseCm(114)).toBe(114);
    expect(parseCm("")).toBeNull();
    expect(parseCm("—")).toBeNull();
    expect(parseCm("environ 40")).toBeNaN();
  });

  it("trouve la ligne de titres et lit chaque article", () => {
    const parsed = parseMeasureSheet([
      ["Mes mesures de décembre"],
      ["Article", "Titre", "Largeur cheville", "Longueur totale", "Largeur à la taille"],
      ["A-0003", "Jean Levi's", 21, "114", "43"],
      ["", "", "", "", ""],
      ["4", "Pull", "", "70,5", "x"],
    ]);
    expect(parsed.error).toBeUndefined();
    expect(parsed.ignoredHeaders).toEqual(["Titre"]);
    expect(parsed.entries).toEqual([
      { row: 3, code: "A-0003", values: { bas_jambe: 21, longueur: 114, tour_taille: 43 }, problems: [] },
      { row: 5, code: "A-0004", values: { longueur: 70.5 }, problems: ["Largeur à la taille : « x » illisible"] },
    ]);
  });

  it("explique quand il manque la colonne Article", () => {
    expect(parseMeasureSheet([["Longueur"], [70]]).error).toMatch(/Article/);
  });
});
