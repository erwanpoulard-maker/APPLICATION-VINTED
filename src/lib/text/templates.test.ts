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

  it("titre façon Vinted avec la taille courte", () => {
    expect(renderTemplate(DEFAULT_TITLE_TEMPLATE, itemTemplateValues(base))).toBe("T-shirt Bisbee vert - Taille M");
  });

  it("description sobre : présentation, état, taille, envoi ; pas de dimensions sans mesure", () => {
    expect(renderTemplate(DEFAULT_DESCRIPTION_TEMPLATE, itemTemplateValues({ ...base, presentation: "Joli t-shirt brodé, agréable à porter." }))).toBe(
      [
        "Joli t-shirt brodé, agréable à porter.",
        "",
        "➡ État : Très bon état, lavé avant envoi",
        "📏 Taille : M / 38 / 10",
        "Matière : 100 % coton",
        "",
        "📦 Envoi rapide et soigné",
        "Prix négociable raisonnablement.",
        "🎁 Réduction si tu t’abonnes à ma boutique ou si tu prends un lot de plusieurs articles.",
      ].join("\n"),
    );
  });

  it("ajoute défauts et mesures quand ils sont saisis", () => {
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
    expect(text.startsWith("⚠ À noter : petite tache au dos. Regardez bien les photos.")).toBe(true);
    expect(text).toContain("Matière : 100 % coton\n- Aisselle à aisselle : 52 cm\n- Longueur : 70,5 cm\n\n📦");
  });

  it("sans état ni taille, les lignes restent correctes", () => {
    const text = renderTemplate(DEFAULT_DESCRIPTION_TEMPLATE, itemTemplateValues({ title: "Jean Levi’s" }));
    expect(text.startsWith("➡ État : lavé avant envoi\n\n📦")).toBe(true);
    expect(text).not.toContain("📏");
  });

  it("remplace les anciens modèles enregistrés à l'inscription", () => {
    expect(effectiveTemplate("titre", "{type} {marque} {couleur} taille {taille}")).toBe(DEFAULT_TITLE_TEMPLATE);
    expect(effectiveTemplate("description", "Mon modèle {titre}")).toBe("Mon modèle {titre}");
  });
});
