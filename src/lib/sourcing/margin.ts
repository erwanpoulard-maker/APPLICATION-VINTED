/**
 * Dropshipping : les chiffres de base. Acheter sur Temu, avoir l'objet en main, puis le revendre
 * d'occasion sur Vinted. Tout est en centimes.
 *
 * Sur Vinted, un particulier ne paie pas de frais de vente : l'acheteur paie la protection et le port.
 * Il reste au vendeur le prix de vente, moins l'emballage. Les prix vus sur une page Vinted sont des prix
 * DEMANDÉS : une vente se fait en général un peu en dessous (offres), voir reglages.ts.
 */

/**
 * Douane d'un objet expédié hors de l'Union européenne, ajoutée par Temu à la commande : 3 € de droit de douane
 * (1er juillet 2026) et 2 € de traitement (1er novembre 2026) par catégorie d'article, plus 20 % de TVA dessus.
 * Une seule fois pour plusieurs exemplaires identiques. Rien pour un objet déjà dans l'Union (« entrepôt local »).
 * Source : douane.gouv.fr, « Petits colis : ce qui change pour vos achats en ligne ».
 */
export const IMPORT_FEE_CENTS = 600;
export const SOURCE_DOUANE = "https://www.douane.gouv.fr/petits-colis-ce-qui-change-pour-vos-achats-en-ligne";

export interface MarginSettings {
  minProfitCents: number;
  costPerSaleCents: number;
}

export const DEFAULT_MARGIN_SETTINGS: MarginSettings = { minProfitCents: 500, costPerSaleCents: 30 };

/** Médiane, sans les 10 % les plus bas et les plus hauts (annonces à 1 € ou délirantes). */
export function typicalPrice(prices: number[]): number | null {
  const p = prices.filter((x) => Number.isFinite(x) && x > 0).sort((a, b) => a - b);
  if (!p.length) return null;
  const cut = p.length >= 10 ? Math.floor(p.length * 0.1) : 0;
  const kept = p.slice(cut, p.length - cut);
  const mid = Math.floor(kept.length / 2);
  return kept.length % 2 ? kept[mid] : Math.round((kept[mid - 1] + kept[mid]) / 2);
}

/** Il faut au moins 5 annonces pour se fier au relevé plutôt qu'à l'estimation. */
export const MIN_VINTED_SAMPLE = 5;

/**
 * Marques qu'on ne trouve pas en vrai sur Temu : un titre qui les cite est
 * presque toujours une copie, interdite sur Vinted (et vendre une copie est un délit).
 */
const BRANDS = [
  "nike", "adidas", "jordan", "yeezy", "new balance", "puma", "asics", "converse", "vans", "the north face", "north face",
  "moncler", "stone island", "ralph lauren", "lacoste", "tommy hilfiger", "calvin klein", "hugo boss", "levi's", "carhartt",
  "louis vuitton", "gucci", "chanel", "dior", "prada", "hermès", "hermes", "balenciaga", "versace", "burberry", "fendi",
  "yves saint laurent", "ysl", "celine", "givenchy", "off-white", "supreme", "stussy", "corteiz", "trapstar", "essentials fear of god",
  "apple", "airpods", "iphone", "samsung", "dyson", "stanley", "owala", "labubu", "pop mart", "pokémon", "pokemon", "disney",
  "lego", "rolex", "cartier", "pandora", "swarovski", "ray-ban", "rayban", "oakley", "michael kors", "longchamp", "ugg", "crocs",
  "zara", "jacquemus", "sézane", "sezane", "canada goose", "arc'teryx", "arcteryx", "patagonia", "timberland", "birkenstock",
  "lululemon", "skims", "loro piana", "max mara", "miu miu", "bottega veneta", "loewe", "armani", "goyard", "vivienne westwood",
  "chrome hearts", "ed hardy", "von dutch", "c.p. company", "cp company", "palm angels", "amiri", "salomon", "hoka", "under armour",
  "dr. martens", "doc martens", "barbour", "fred perry",
];

export function brandRisk(title: string): string | null {
  const t = ` ${title.toLowerCase().normalize("NFC")} `;
  const hit = BRANDS.find((b) => new RegExp(`[^a-z0-9]${b.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}[^a-z0-9]`).test(t));
  return hit ?? null;
}

/** Lit « 12,99 € », « €12.99 », « 12.99 » ou 12.99 en centimes. */
export function parsePriceToCents(value: unknown): number | null {
  if (typeof value === "number") return Number.isFinite(value) && value >= 0 ? Math.round(value * 100) : null;
  if (typeof value !== "string") return null;
  const m = value.replace(/\s| /g, "").match(/(\d+(?:[.,]\d{1,2})?)/);
  if (!m) return null;
  const n = Number.parseFloat(m[1].replace(",", "."));
  return Number.isFinite(n) ? Math.round(n * 100) : null;
}

/** Numéro produit Temu dans une adresse (…-g-601099512345678.html, ou goods_id=…). */
export function temuGoodsId(url: string | null | undefined): string | null {
  if (!url) return null;
  const m = url.match(/-g-(\d{6,20})\.html/) ?? url.match(/[?&]goods_id=(\d{6,20})/);
  return m ? m[1] : null;
}

export function temuSearchUrl(query: string): string {
  return `https://www.temu.com/fr/search_result.html?search_key=${encodeURIComponent(query)}`;
}

/** Recherche Vinted triée par pertinence, en occasion (très bon état, bon état). */
export function vintedSearchUrl(query: string): string {
  return `https://www.vinted.fr/catalog?search_text=${encodeURIComponent(query)}`;
}

/** Les mots d'une recherche, pour reconnaître un relevé Vinted fait sur ce produit. */
export function normalizeQuery(q: string): string {
  return q
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}
