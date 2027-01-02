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
    expect(
      renderTemplate(DEFAULT_TITLE_TEMPLATE, itemTemplateValues({ title: "Jean Levi’s 501 coupe droite bleu délavé", brand: "Levi's", color: "Bleu", size: "W30/L34 - 40FR", numero: "A12" })),
    ).toBe("Jean Levi’s 501 coupe droite bleu délavé - Taille W30/L34 - 40FR / #A12");
  });

  it("complète un titre sans marque ni couleur, sans toucher aux mots écrits", () => {
    expect(itemTemplateValues({ title: "Jean droit", brand: "Levi's", color: "Bleu" }).titre_complet).toBe("Jean droit Levi's bleu");
    expect(itemTemplateValues({ title: "Jean Denizen brut", brand: "Denizen from Levi's", color: "Bleu" }).titre_complet).toBe("Jean Denizen brut bleu");
    expect(itemTemplateValues({ title: "Pull jacquard rouge", brand: "Vintage Dressing", color: "Rouge" }).titre_complet).toBe("Pull jacquard rouge");
  });

  const jean = {
    title: "Jean Levi’s 501 coupe droite bleu délavé",
    categoryKey: "h.vet.jeans.jeans_coupe_droite",
    brand: "Levi's",
    color: "Bleu",
    size: "W30/L34 - 40FR",
    conditionLabel: "Très bon état",
  };

  it("un jean complet : présentation, état, mesures, envoi, mots-clés en six langues", () => {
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
        "Jean coupe droite, cinq poches.",
        "⚠ À noter : petite tache au genou. Regarde bien les photos.",
        "",
        "➡ État : Très bon état, lavé avant envoi",
        "📏 Taille : W30/L34 - 40FR",
        "- Tour de taille : 40,5 cm",
        "- Longueur : 111 cm",
        "- Bas de jambe : 20,5 cm",
        "",
        "📦 Envoi rapide et soigné",
        "Prix négociable raisonnablement.",
        "🎁 Réduction si tu t’abonnes à ma boutique ou si tu prends un lot de plusieurs articles.",
        "",
        "────────────────",
        "",
        "Mots-clés :",
        "",
        "Jean, levi's, levis, levi's 501, 501, coupe droite, droit, bleu délavé, homme, jeans, pantalon, denim, streetwear, casual, friperie, seconde main, W30 L34",
        "",
        "Jeans, levi's 501, straight fit, washed blue, men, denim, streetwear, casual, thrift, second hand",
        "",
        "Jeans, gerade, blau verwaschen, herren, jeanshose, denim, gebraucht",
        "",
        "Vaqueros, recto, azul desgastado, hombre, pantalón vaquero, tejanos, segunda mano",
        "",
        "Jeans, dritto, blu slavato, uomo, pantaloni, denim, seconda mano",
        "",
        "Calças de ganga, reto, azul desbotado, homem, jeans, denim, segunda mão",
      ].join("\n"),
    );
  });

  it("sans état, taille ni type connu, les lignes restent correctes", () => {
    const text = renderTemplate(DEFAULT_DESCRIPTION_TEMPLATE, itemTemplateValues({ title: "Objet" }));
    expect(text).toBe("➡ État : lavé avant envoi\n\n📦 Envoi rapide et soigné\nPrix négociable raisonnablement.\n🎁 Réduction si tu t’abonnes à ma boutique ou si tu prends un lot de plusieurs articles.");
  });

  it("remplace les anciens modèles enregistrés à l'inscription", () => {
    expect(effectiveTemplate("titre", "{type} {marque} {couleur} taille {taille}")).toBe(DEFAULT_TITLE_TEMPLATE);
    expect(effectiveTemplate("description", "Mon modèle {titre}")).toBe("Mon modèle {titre}");
  });
});
