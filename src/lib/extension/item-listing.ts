import { splitColors } from "@/lib/catalog/attributes";
import { resolveCategory } from "@/lib/catalog/vinted";
import { CONDITION_LABELS } from "@/lib/domain/status";
import { getItemByCode, getTextTemplates } from "@/lib/data/queries";
import { listingTexts } from "@/lib/text/item-text";
import { MAX_VINTED_PHOTOS, toExtensionListing, type ExtensionListing } from "./listing";

type ItemData = NonNullable<Awaited<ReturnType<typeof getItemByCode>>>;
type Templates = Awaited<ReturnType<typeof getTextTemplates>>;

/** L'annonce telle que l'extension la reçoit, à partir d'une fiche déjà chargée. */
export function extensionListingFor(data: ItemData, templates: Templates): { listing: ExtensionListing; photoUrls: string[] } | null {
  const item = data.item;
  if (!item) return null;
  const { title, description } = listingTexts(data, templates);
  return {
    listing: toExtensionListing({
      code: item.code,
      title,
      description,
      priceCents: item.current_price_cents,
      brand: item.brands?.name,
      size: item.size_label,
      // Chemin lu dans le catalogue actuel (celui gardé en base peut dater d'avant une mise à jour).
      category: resolveCategory(item.categories?.key)?.path ?? item.categories?.vinted_path ?? item.categories?.name,
      color: item.color,
      colors: splitColors(item.color),
      condition: item.condition ? CONDITION_LABELS[item.condition] : null,
      material: item.material,
    }),
    photoUrls: data.photos.flatMap((p) => (p.displayUrl ? [p.displayUrl] : [])).slice(0, MAX_VINTED_PHOTOS),
  };
}
