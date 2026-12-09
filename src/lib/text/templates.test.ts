import { describe, expect, it } from "vitest";
import { DEFAULT_DESCRIPTION_TEMPLATE, DEFAULT_TITLE_TEMPLATE, effectiveTemplate, itemTemplateValues, renderTemplate } from "./templates";

describe("renderTemplate", () => {
  it("n'écrit pas de texte conditionnel quand la valeur manque", () => {
    expect(renderTemplate("{marque} {couleur?en }{couleur}", { marque: "Nike" })).toBe("Nike");
    expect(renderTemplate("{marque} {couleur?en }{couleur}", { marque: "Nike", couleur: "noir" })).toBe("Nike en noir");
  });
});

describe("modèles par défaut (formulation de l'utilisateur)", () => {
  const base = {
    title: "T-shirt Bisbee vert",
    size: "M / 38 / 10",
    material: "100 % coton",
    conditionLabel: "Très bon état",
  };

  it("titre court avec la taille courte", () => {
    expect(renderTemplate(DEFAULT_TITLE_TEMPLATE, itemTemplateValues(base))).toBe("T-shirt Bisbee vert taille M");
  });

  it("description détaillée avec la partie état, sans dimensions si aucune mesure", () => {
    expect(renderTemplate(DEFAULT_DESCRIPTION_TEMPLATE, itemTemplateValues(base))).toBe(
      [
        "T-shirt Bisbee vert, taille M / 38 / 10.",
        "Matière : 100 % coton",
        "",
        "État :",
        "Très bon état, lavé avant envoi, envoi rapide.",
        "Prix négociable raisonnablement.",
        "Réduction possible si tu t’abonnes à ma boutique ou si tu prends un lot de plusieurs articles.",
      ].join("\n"),
    );
  });

  it("ajoute défauts et partie dimensions quand ils sont saisis", () => {
    const text = renderTemplate(
      DEFAULT_DESCRIPTION_TEMPLATE,
      itemTemplateValues({
        ...base,
        defects: ["petite tache au dos"],
        measures: [
          { label: "Aisselle à aisselle", valueCm: 52 },
          { label: "Longueur", valueCm: 70.5 },
        ],
      }),
    );
    expect(text).toContain("À noter : petite tache au dos");
    expect(text.endsWith("Dimensions (à plat) :\n- Aisselle à aisselle : 52 cm\n- Longueur : 70,5 cm")).toBe(true);
    expect(text).toContain("articles.\n\nDimensions");
  });

  it("sans état renseigné, la phrase reste correcte", () => {
    const text = renderTemplate(DEFAULT_DESCRIPTION_TEMPLATE, itemTemplateValues({ title: "Jean Levi’s" }));
    expect(text).toContain("État :\nLavé avant envoi, envoi rapide.");
    expect(text.startsWith("Jean Levi’s.")).toBe(true);
  });

  it("remplace les anciens modèles enregistrés à l'inscription", () => {
    expect(effectiveTemplate("titre", "{type} {marque} {couleur} taille {taille}")).toBe(DEFAULT_TITLE_TEMPLATE);
    expect(effectiveTemplate("description", "Mon modèle {titre}")).toBe("Mon modèle {titre}");
  });
});
