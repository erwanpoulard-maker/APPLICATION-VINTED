import type { GarmentInfo } from "./types";

/**
 * Textes de départ tirés de la reconnaissance visuelle.
 * Ils pré-remplissent l'article ; tout reste modifiable sur la fiche.
 */

const cap = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s);

/** Titre court : « T-shirt Bisbee vert ». */
export function garmentTitle(info: GarmentInfo | undefined): string | null {
  if (!info || !info.type) return null;
  const title = [cap(info.type.trim()), info.brand, info.color?.toLowerCase()].filter(Boolean).join(" ");
  return title.length > 0 ? title : null;
}
