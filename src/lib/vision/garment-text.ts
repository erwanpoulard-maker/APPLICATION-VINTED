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

const RULES: [RegExp, string][] = [
  [/maillot|bikini|short de bain|boxer de bain|slip de bain|tankini/, "maillot"],
  [/chaussure|basket|sneaker|botte|bottine|sandale|escarpin|mocassin|tong|derby|espadrille/, "chaussures"],
  [/veste|manteau|blouson|doudoune|parka|trench|imperm[ée]able|gilet sans manche|blazer|coupe-vent/, "veste"],
  [/robe/, "robe"],
  [/jupe/, "jupe"],
  [/short|bermuda/, "short"],
  [/ensemble|survêtement|surv[eê]tement|tailleur|costume|combinaison/, "ensemble"],
  [/sac|ceinture|casquette|bonnet|[ée]charpe|foulard|chapeau|gants|lunettes|bijou|montre|portefeuille|cravate/, "accessoire"],
  [/t-shirt|tee|pull|sweat|hoodie|chemise|polo|d[ée]bardeur|top|blouse|cardigan|gilet|crop|body|maillot de foot/, "haut"],
  [/jean|pantalon|jogging|legging|chino|cargo|salopette/, "pantalon"],
];

/** Clé de catégorie probable d'après le type reconnu (« maillot de bain » → maillot). */
export function guessCategoryKey(type: string | null | undefined): string | null {
  if (!type) return null;
  const t = type.toLowerCase();
  for (const [re, key] of RULES) if (re.test(t)) return key;
  return null;
}
