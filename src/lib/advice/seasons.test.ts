import { describe, expect, it } from "vitest";
import { astuceDuJour } from "./seasons";

describe("l'astuce du jour", () => {
  it("propose d'acheter hors saison ce qui se vendra ensuite", () => {
    expect(astuceDuJour("2026-12-28")).toEqual({
      titre: "En décembre, cherchez des maillots de bain",
      texte: "C’est hors saison, donc moins cher. Ça se vend ensuite d’avril à juillet : maillots, shorts de bain.",
    });
  });

  it("change d'un jour à l'autre quand le mois propose plusieurs idées", () => {
    const juillet = Array.from({ length: 4 }, (_, i) => astuceDuJour(`2026-07-0${i + 1}`).titre);
    expect(new Set(juillet).size).toBe(4);
  });

  it("a toujours quelque chose à dire, dans un français correct", () => {
    for (let m = 1; m <= 12; m++)
      for (let j = 1; j <= 9; j++) {
        const { titre, texte } = astuceDuJour(`2026-${String(m).padStart(2, "0")}-0${j}`);
        expect(titre).toMatch(/^En \S+, (cherchez des|publiez vos) \S/);
        expect(texte).not.toMatch(/undefined|\bde [aeiouéè]/);
      }
  });
});
