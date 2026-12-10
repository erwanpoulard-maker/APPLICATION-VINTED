import type { getItemByCode } from "@/lib/data/queries";
import { CONDITION_LABELS } from "@/lib/domain/status";
import { itemTemplateValues, renderTemplate } from "./templates";

type ItemData = Extract<NonNullable<Awaited<ReturnType<typeof getItemByCode>>>, { photos: unknown }>;

/**
 * Titre et description prêts à copier pour Vinted.
 * La description enregistrée sur la fiche (proposée par l'IA ou retouchée)
 * l'emporte ; sinon elle est écrite avec le modèle du compte.
 */
export function listingTexts(data: ItemData, templates: { titre: string; description: string }) {
  const { item, defects, measures } = data;
  const values = itemTemplateValues({
    title: item.title,
    type: item.categories?.name ?? null,
    defects,
    brand: item.brands?.name,
    color: item.color,
    size: item.size_label,
    material: item.material,
    conditionLabel: item.condition ? CONDITION_LABELS[item.condition] : null,
    measures,
    presentation: item.presentation,
  });
  const saved = item.description?.trim();
  return {
    title: renderTemplate(templates.titre, values),
    description: saved || renderTemplate(templates.description, values),
    /** Vrai si la description vient du modèle (rien d'enregistré sur la fiche). */
    generated: !saved,
  };
}
