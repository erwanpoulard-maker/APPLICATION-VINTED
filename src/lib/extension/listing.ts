/** Annonce envoyée à l'extension « Vendia · Remplir l'annonce Vinted ». */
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
  /** Matières avec les noms de Vinted, la principale d'abord (« 80 % coton, 20 % lin » → Coton, Lin). */
  materials: string[];
}

export const VINTED_SELL_URL = "https://www.vinted.fr/items/new";
/** Le même, marqué : l'extension sait que c'est cet onglet-là qu'elle doit remplir, et pas un autre. */
export const VINTED_FILL_URL = `${VINTED_SELL_URL}#vendia`;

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
 * Taille telle que Vinted l'affiche. Les jeans sont rangés « W33 - 42FR » ou « W33/L34 - 42FR » dans Vendia,
 * et Vinted propose des pastilles « W33 | FR 42 » (sans la longueur, vu dans la vidéo du 12/12/2026).
 */
export function sizeForVinted(size: string | null | undefined): string {
  const s = size?.trim() ?? "";
  const jean = /^W\s*(\d+)(?:\s*\/\s*L\s*\d+)?\s*-\s*(\d+)\s*FR$/i.exec(s);
  return jean ? `W${jean[1]} | FR ${jean[2]}` : s;
}

// Mots qui ne font pas partie du nom de la matière chez Vinted.
const MATERIAL_FILLER = /\b(100|pur|pure|bio|biologique|organique|recycl[ée]e?s?|naturel(le)?|majoritairement|principalement|env(iron)?|de|du|en|la|le)\b/gi;
// Écritures courantes → nom de la liste de Vinted.
const MATERIAL_ALIASES: [RegExp, string][] = [
  [/^(coton|cotton)$/, "Coton"],
  [/^(laine|wool)$/, "Laine"],
  [/^(laine )?m[ée]rinos$/, "Mérinos"],
  [/^(cachemire|cashmere)$/, "Cachemire"],
  [/^(lin|linen)$/, "Lin"],
  [/^(soie|silk)$/, "Soie"],
  [/^(polyester|poly)$/, "Polyester"],
  [/^([ée]lasthann?e|spandex|lycra)$/, "Élasthanne"],
  [/^(nylon|polyamide)$/, "Nylon"],
  [/^(acrylique|acrylic)$/, "Acrylique"],
  [/^(viscose|rayonne)$/, "Viscose"],
  [/^(cuir|leather)$/, "Cuir"],
  [/^(simili ?cuir|cuir synth[ée]tique|faux cuir)$/, "Similicuir"],
  [/^(alpaga|alpaca)$/, "Alpaga"],
  [/^mohair$/, "Mohair"],
  [/^(denim|jean)$/, "Denim"],
  [/^(lyocell|tencel)$/, "Lyocell"],
];

/**
 * Matière(s) telles que Vinted les nomme : « 100 % coton » → ["Coton"],
 * « 20 % polyester, 80 % coton » → ["Coton", "Polyester"] (la plus présente d'abord), au plus 3,
 * sans les traces de moins de 15 % (« 98 % coton, 2 % élasthanne » → ["Coton"]).
 */
export function materialsForVinted(raw: string | null | undefined): string[] {
  const s = raw?.trim() ?? "";
  if (!s) return [];
  const parts = s
    // « 98% coton 2% élasthanne » : chaque pourcentage ouvre une nouvelle matière.
    .replace(/\s+(?=\d+(?:[.,]\d+)?\s*%)/g, ",")
    .split(/\s*(?:,|;|\/|\+|\bet\b|\n)\s*/i)
    .map((p, i) => {
      const pct = /(\d+(?:[.,]\d+)?)\s*%/.exec(p);
      const name = p
        .replace(/\d+(?:[.,]\d+)?\s*%?/g, " ")
        .replace(MATERIAL_FILLER, " ")
        .replace(/[^\p{L}' -]/gu, " ")
        .replace(/\s+/g, " ")
        .trim();
      return { name, pct: pct ? Number(pct[1].replace(",", ".")) : null, i };
    })
    .filter((p) => p.name);
  parts.sort((a, b) => (b.pct ?? -1) - (a.pct ?? -1) || a.i - b.i);
  // Un petit pourcentage (2 % d'élasthanne) n'est pas « la matière » de l'article pour un acheteur.
  const main = parts.filter((p, i) => i === 0 || p.pct === null || p.pct >= 15);
  const names = main.map(({ name }) => {
    const low = name.toLowerCase();
    const alias = MATERIAL_ALIASES.find(([re]) => re.test(low));
    return alias ? alias[1] : low.charAt(0).toUpperCase() + low.slice(1);
  });
  return names.filter((n, i) => names.indexOf(n) === i).slice(0, 3);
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
    material: materialsForVinted(input.material).join(", ") || (input.material?.trim() ?? ""),
    materials: materialsForVinted(input.material),
  };
}
