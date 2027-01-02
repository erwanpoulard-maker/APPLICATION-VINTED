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

  const jean = {
    title: "Jean Levi’s 501 coupe droite bleu délavé",
    categoryKey: "h.vet.jeans.jeans_coupe_droite",
    brand: "Levi's",
    color: "Bleu",
    size: "W30/L34 - 40FR",
    conditionLabel: "Très bon état",
  };

  it("un jean complet : avantage, état, mesures, envoi, mots-clés en six langues", () => {
    const text = renderTemplate(
      DEFAULT_DESCRIPTION_TEMPLATE,
      itemTemplateValues({
        ...jean,
        presentation: "Jean coupe droite, cinq poches.",
        defects: ["petite tache au genou"],
        measures: [
          { label: "Tour de taille", valueCm: 40.5 },
          { label: "Longueur", valueCm: 111 },
          { label: "Bas de jambe", valueCm: 20.5 },
        ],
      }),
    );
    expect(text).toBe(
      [
        "🎁 Réduction pour les abonnés et pour les lots",
        "",
        "Jean coupe droite, cinq poches.",
        "",
        "➡️ État : Très bon état, lavé avant envoi",
        "⚠️ À noter : petite tache au genou (voir les photos)",
        "",
        "📏 Taille : W30/L34 - 40FR (homme)",
        "Largeur à la taille à plat → 40,5 cm",
        "Longueur totale → 111 cm",
        "Largeur cheville → 20,5 cm",
        "",
        "📦 Envoi rapide et soigné",
        "",
        "────────────────",
        "",
        "Mots-clés :",
        "",
        "Jean, levi's, levis, levi's 501, 501, coupe droite, bleu délavé, homme, friperie, seconde main, W30 L34",
        "",
        "Jeans, levi's 501, straight fit, washed blue, men, second hand",
        "",
        "Jeans, gerade, blau verwaschen, herren, gebraucht",
        "",
        "Vaqueros, recto, azul desgastado, hombre, segunda mano",
        "",
        "Jeans, dritto, blu slavato, uomo, seconda mano",
        "",
        "Calças de ganga, reto, azul desbotado, homem, segunda mão",
      ].join("\n"),
    );
  });

  it("sans état, taille ni type connu, les lignes restent correctes", () => {
    const text = renderTemplate(DEFAULT_DESCRIPTION_TEMPLATE, itemTemplateValues({ title: "Objet" }));
    expect(text).toBe("🎁 Réduction pour les abonnés et pour les lots\n\n➡️ État : lavé avant envoi\n\n📦 Envoi rapide et soigné");
  });

  it("remplace les anciens modèles enregistrés à l'inscription", () => {
    expect(effectiveTemplate("titre", "{type} {marque} {couleur} taille {taille}")).toBe(DEFAULT_TITLE_TEMPLATE);
    expect(effectiveTemplate("description", "Mon modèle {titre}")).toBe("Mon modèle {titre}");
  });
});
