/** Annonce envoyée à l'extension « Pli · Remplir l'annonce Vinted ». */
export interface ExtensionListing {
  code: string;
  title: string;
  description: string;
  price: string;
  brand: string;
  size: string;
  category: string;
  /** Les étapes du chemin de catégorie, comme dans les listes de Vinted. */
  categoryPath: string[];
  color: string;
  /** Une ou deux couleurs, avec les noms de Vinted. */
  colors: string[];
  condition: string;
  material: string;
}

export const VINTED_SELL_URL = "https://www.vinted.fr/items/new";

/** Le nombre de photos qu'accepte une annonce Vinted. */
export const MAX_VINTED_PHOTOS = 20;

/** 1250 → « 12,50 », 1200 → « 12 », comme on le taperait dans Vinted. */
export function priceForVinted(cents: number | null | undefined): string {
  if (cents == null || cents <= 0) return "";
  const euros = Math.floor(cents / 100);
  const rest = cents % 100;
  return rest === 0 ? String(euros) : `${euros},${String(rest).padStart(2, "0")}`;
}

/** « Femme > Jeans > Jeans droits » → ["Femme", "Jeans", "Jeans droits"]. */
export function categorySteps(path: string | null | undefined): string[] {
  if (!path) return [];
  return path.split(/\s*(?:>|›|\/)\s*/).filter(Boolean);
}

/** « Femme > Jeans > Jeans droits » : on garde les mots de Vinted, avec un séparateur lisible. */
export function categoryForVinted(path: string | null | undefined): string {
  if (!path) return "";
  return path
    .split(/\s*(?:>|›|\/)\s*/)
    .filter(Boolean)
    .join(" › ");
}

/**
 * Taille telle que Vinted l'affiche. Les jeans sont rangés « W33 - 42FR » ou « W33/L34 - 42FR » dans Pli,
 * et Vinted propose des pastilles « W33 | FR 42 » (sans la longueur, vu dans la vidéo du 12/12/2026).
 */
export function sizeForVinted(size: string | null | undefined): string {
  const s = size?.trim() ?? "";
  const jean = /^W\s*(\d+)(?:\s*\/\s*L\s*\d+)?\s*-\s*(\d+)\s*FR$/i.exec(s);
  return jean ? `W${jean[1]} | FR ${jean[2]}` : s;
}

export function toExtensionListing(input: {
  code: string;
  title: string;
  description: string;
  priceCents: number | null | undefined;
  brand?: string | null;
  size?: string | null;
  category?: string | null;
  color?: string | null;
  colors?: string[];
  condition?: string | null;
  material?: string | null;
}): ExtensionListing {
  return {
    code: input.code,
    title: input.title.trim(),
    description: input.description.trim(),
    price: priceForVinted(input.priceCents),
    brand: input.brand?.trim() ?? "",
    size: sizeForVinted(input.size),
    category: categoryForVinted(input.category),
    categoryPath: categorySteps(input.category),
    color: input.color?.trim() ?? "",
    colors: (input.colors ?? []).slice(0, 2),
    condition: input.condition ?? "",
    material: input.material?.trim() ?? "",
  };
}
