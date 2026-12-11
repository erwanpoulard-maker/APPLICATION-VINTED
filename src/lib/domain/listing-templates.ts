import { chainOf } from "@/lib/catalog/vinted";

/**
 * Modèles d'annonce à trous, nommés (« Jean Levi's », « Pull laine »).
 * Choix pour un article : celui choisi sur la fiche ; sinon celui de sa
 * catégorie la plus précise (un modèle « Jeans » sert aussi aux « Jeans
 * slim ») ; sinon le modèle général des réglages.
 */
export interface ListingTemplate {
  id: string;
  name: string;
  category_key: string | null;
  title_template: string;
  description_template: string;
}

export function pickListingTemplate<T extends ListingTemplate>(templates: T[], item: { templateId?: string | null; categoryKey?: string | null }): T | null {
  if (item.templateId) {
    const chosen = templates.find((t) => t.id === item.templateId);
    if (chosen) return chosen;
  }
  const chain = chainOf(item.categoryKey);
  for (let i = chain.length - 1; i >= 0; i--) {
    const hit = templates.find((t) => t.category_key === chain[i]);
    if (hit) return hit;
  }
  return null;
}
