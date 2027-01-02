import { describe, expect, it } from "vitest";
import { keywordsFor } from "./keywords";

const lines = (item: Parameters<typeof keywordsFor>[0]) => keywordsFor(item)?.split("\n\n") ?? [];

describe("mots-clés", () => {
  it("prend le type le plus tôt dans le titre", () => {
    expect(lines({ title: "Veste en jean Lee bleue", brand: "Lee", color: "Bleu" })[1]).toBe("denim jacket, lee, blue, jean jacket, trucker jacket, streetwear, thrift, second hand");
    expect(lines({ title: "Pull Lacoste à porter sur un jean", brand: "Lacoste" })[2]).toBe("pullover, strickpullover, gebraucht");
  });
  it("se rabat sur la catégorie quand le titre ne dit pas le type", () => {
    expect(lines({ title: "Levi's 501", brand: "Levi's", categoryKey: "f.vet.jeans.jeans_droits" })[3]).toBe("vaqueros, recto, mujer, pantalón vaquero, tejanos, segunda mano");
  });
  it("n'invente rien : ni marque, ni « vintage », ni modèle absents de la fiche", () => {
    const all = keywordsFor({ title: "Pull col zippé Tommy Hilfiger gris", brand: "Tommy Hilfiger", color: "Gris", material: "100 % coton", size: "XL / 42 / 14", categoryKey: "h.vet.sweats.pulls_et_pulls_a_capuche" })!;
    expect(all.split("\n\n")[0]).toBe("pull, tommy hilfiger, col zippé, gris, coton, homme, pullover, maille, tricot, casual, friperie, seconde main, XL");
    expect(all).not.toMatch(/vintage|levi|capuche|hoodie/);
  });
  it("rien si le type est inconnu", () => {
    expect(keywordsFor({ title: "Objet" })).toBeNull();
    expect(keywordsFor({ title: "Pull bleu", presentation: "Logo sur la poitrine droite." })).not.toContain("coupe droite");
  });
});
