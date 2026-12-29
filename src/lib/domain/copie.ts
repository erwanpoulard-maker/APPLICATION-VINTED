/** Ce qu'un deuxième exemplaire bien réel du même article reprend du premier. Jamais ses photos, ni son numéro. */
const REPRIS = ["title", "description", "brand_id", "category_id", "size_label", "color", "material", "presentation", "target_price_cents", "floor_price_cents", "listing_template_id"] as const;

export function reprendre<T extends object>(source: T): Pick<T, Extract<(typeof REPRIS)[number], keyof T>> {
  return Object.fromEntries(REPRIS.filter((k) => k in source).map((k) => [k, source[k as keyof T]])) as Pick<T, Extract<(typeof REPRIS)[number], keyof T>>;
}
