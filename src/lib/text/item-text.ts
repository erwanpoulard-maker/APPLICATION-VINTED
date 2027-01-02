import type { getItemByCode } from "@/lib/data/queries";
import { CONDITION_LABELS } from "@/lib/domain/status";
import { isStaleTemplateRender, itemTemplateValues, renderTemplate } from "./templates";
import { pickListingTemplate, type ListingTemplate } from "@/lib/domain/listing-templates";

type ItemData = Extract<NonNullable<Awaited<ReturnType<typeof getItemByCode>>>, { photos: unknown }>;

/**
 * Titre et description prêts à copier pour Vinted.
 * La description enregistrée sur la fiche (proposée par l'IA ou retouchée)
 * l'emporte ; sinon elle est écrite avec le modèle : celui choisi sur la
 * fiche, sinon celui de sa catégorie, sinon le modèle général du compte.
 */
export function listingTexts(data: ItemData, templates: { titre: string; description: string; custom?: ListingTemplate[] }) {
  const { item, defects, measures } = data;
  const chosen = pickListingTemplate(templates.custom ?? [], {
    templateId: (item as { listing_template_id?: string | null }).listing_template_id,
    categoryKey: item.categories?.key,
  });
  const titre = chosen?.title_template ?? templates.titre;
  const desc = chosen?.description_template ?? templates.description;
  const values = itemTemplateValues({
    numero: item.numero,
    title: item.title,
    type: item.categories?.name ?? null,
    categoryKey: item.categories?.key,
    defects,
    brand: item.brands?.name,
    color: item.color,
    size: item.size_label,
    material: item.material,
    conditionLabel: item.condition ? CONDITION_LABELS[item.condition] : null,
    measures,
    presentation: item.presentation,
  });
  const stored = item.description?.trim();
  const saved = stored && !isStaleTemplateRender(stored, values) ? stored : undefined;
  return {
    title: renderTemplate(titre, values),
    description: saved || renderTemplate(desc, values),
    /** Modèle nommé utilisé (null = modèle général). */
    template: chosen ? { id: chosen.id, name: chosen.name } : null,
    /** Vrai si la description vient du modèle (rien d'enregistré sur la fiche). */
    generated: !saved,
  };
}
