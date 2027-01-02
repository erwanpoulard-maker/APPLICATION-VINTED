import { describe, expect, it } from "vitest";
import { missingForPublish } from "./publish-plan";
import { DEFAULT_DESCRIPTION_TEMPLATE, isStaleTemplateRender, renderTemplate } from "@/lib/text/templates";

describe("prêt à publier", () => {
  const base = { title: "Pull", priceCents: 2000, photoCount: 5, categoryKey: "f.vet.jupes" };
  it("demande l'état et la taille quand Vinted les exige", () => {
    expect(missingForPublish({ ...base, condition: null, sizeLabel: null, needsSize: true })).toEqual(["état", "taille"]);
    expect(missingForPublish({ ...base, condition: "tres_bon", sizeLabel: "M", needsSize: true })).toEqual([]);
    // Une catégorie qui a encore des sous-catégories ne suffit pas à Vinted.
    expect(missingForPublish({ ...base, categoryKey: "h.vet.manteaux.vestes" })).toEqual(["catégorie à préciser"]);
    expect(missingForPublish({ ...base, categoryKey: "f.accessoires" })).toEqual(["catégorie à préciser"]);
    expect(missingForPublish({ ...base, condition: "bon", sizeLabel: null, needsSize: false })).toEqual([]);
  });
  it("ne juge pas ce qui n'est pas fourni", () => {
    expect(missingForPublish(base)).toEqual([]);
  });
});

describe("description d'un ancien modèle", () => {
  const values = { presentation: "Pull col V.", defauts: "petite maille tirée", etat: "", taille: "", matiere: "coton", mesures: "" };
  it("reconnaît le rendu de l'ancien modèle « Regardez »", () => {
    const old = "Pull col V.\n⚠ À noter : petite maille tirée. Regardez bien les photos.\n\n➡ État : lavé avant envoi\n\nMatière : coton\n\n📦 Envoi rapide et soigné\nPrix négociable raisonnablement.\n🎁 Réduction si tu t’abonnes à ma boutique ou si tu prends un lot de plusieurs articles.";
    expect(isStaleTemplateRender(old, values)).toBe(true);
  });
  it("garde une description retouchée à la main", () => {
    const edited = renderTemplate(DEFAULT_DESCRIPTION_TEMPLATE, values) + " Très douce.";
    expect(isStaleTemplateRender(edited, values)).toBe(false);
  });
});
