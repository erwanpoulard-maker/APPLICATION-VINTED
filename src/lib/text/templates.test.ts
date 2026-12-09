import { describe, expect, it } from "vitest";
import { itemTemplateValues, renderTemplate } from "./templates";

const TITLE = "{type} {marque} {couleur} taille {taille}";
const DESCRIPTION =
  "{type} {marque} {couleur}{matiere?, }{matiere}. Taille {taille}.\n{etat}{defauts?\nDéfauts : }{defauts}.\n{mesures?Mesures à plat : }{mesures}\nEnvoi rapide et soigné.";

describe("renderTemplate", () => {
  const values = itemTemplateValues({
    type: "Pull col V",
    brand: "Tommy Hilfiger",
    color: "Bleu ciel",
    size: "L",
    material: "100 % coton Pima",
    conditionLabel: "Très bon état",
    measures: [
      { label: "Aisselle à aisselle", valueCm: 56 },
      { label: "Longueur", valueCm: 68 },
    ],
  });

  it("génère le titre", () => {
    expect(renderTemplate(TITLE, values)).toBe("Pull col V Tommy Hilfiger bleu ciel taille L");
  });

  it("génère la description et omet ce qui manque", () => {
    expect(renderTemplate(DESCRIPTION, values)).toBe(
      "Pull col V Tommy Hilfiger bleu ciel, 100 % coton Pima. Taille L.\nTrès bon état.\nMesures à plat : aisselle à aisselle 56 cm, longueur 68 cm.\nEnvoi rapide et soigné.",
    );
  });

  it("n'écrit pas de texte conditionnel quand la valeur manque", () => {
    expect(renderTemplate("{marque} {couleur?en }{couleur}", { marque: "Nike" })).toBe("Nike");
    expect(renderTemplate("{marque} {couleur?en }{couleur}", { marque: "Nike", couleur: "noir" })).toBe("Nike en noir");
  });
});
