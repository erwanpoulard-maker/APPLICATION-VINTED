import { describe, expect, it } from "vitest";
import { matchHeader, parseCm, parseMeasureSheet, trouverArticle } from "./sheet";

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

  it("retrouve l'article par son numéro, sinon par son ancienne référence", () => {
    const a = (code: string, numero: string | null) => ({ code, numero });
    const stock = [a("A-0012", "1.1"), a("A-0013", "1.10"), a("A-0014", "2.3"), a("A-0015", null), a("A-0016", "4"), a("A-0017", "4")];
    expect(trouverArticle("n° 1,10", stock)).toEqual({ article: stock[1] });
    expect(trouverArticle(2.3, stock)).toEqual({ article: stock[2] });
    expect(trouverArticle("a-0015", stock)).toEqual({ article: stock[3] });
    // Tapé comme un nombre dans Excel, 1.10 est devenu 1.1 : on demande plutôt que de se tromper de vêtement.
    expect(trouverArticle(1.1, stock)).toHaveProperty("erreur");
    expect(trouverArticle("1.1", stock)).toEqual({ article: stock[0] });
    expect(trouverArticle(4, stock)).toHaveProperty("erreur");
    expect(trouverArticle("pull", stock)).toEqual({ erreur: "article introuvable" });
  });

  it("lit les centimètres", () => {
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
      { row: 3, article: "A-0003", values: { bas_jambe: 21, longueur: 114, tour_taille: 43 }, problems: [] },
      { row: 5, article: "4", values: { longueur: 70.5 }, problems: ["Largeur à la taille : « x » illisible"] },
    ]);
  });

  it("explique quand il manque la colonne Article", () => {
    expect(parseMeasureSheet([["Longueur"], [70]]).error).toMatch(/Article/);
  });
});
