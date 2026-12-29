/**
 * Recherche de produits : le calcul. Acheter sur Temu, s'en servir, puis
 * revendre d'occasion sur Vinted. Tout est en centimes.
 *
 * Sur Vinted, un particulier ne paie pas de frais de vente : l'acheteur paie la
 * protection et le port. Il reste au vendeur le prix affiché, moins l'emballage.
 * Les prix vus sur une page Vinted sont des prix DEMANDÉS : une vente se fait
 * en général un peu en dessous (offres), d'où la décote ci-dessous.
 */

export const OFFER_DISCOUNT = 0.85;

/**
 * Frais d'importation d'un article expédié hors de l'Union européenne, ajoutés par Temu à la commande :
 * 3 € de droit de douane (1er juillet 2026) et 2 € de traitement (1er novembre 2026), par catégorie d'article.
 * Source : douane.gouv.fr, « Petits colis : ce qui change pour vos achats en ligne ».
 * Un article d'un entrepôt local (déjà dans l'Union) n'en paie pas.
 */
export const IMPORT_FEE_CENTS = 500;

export interface MarginInput {
  temuPriceCents: number | null;
  /** Frais d'importation à ajouter au prix affiché (0 quand le prix payé est connu). */
  importCents?: number;
  /** Prix de revente estimé par l'IA (occasion, bon état). */
  resaleCents: number | null;
  /** Prix relevés sur une page de recherche Vinted (prix demandés). */
  vintedPricesCents?: number[];
  demand?: number | null;
  riskLevel?: "ok" | "attention" | "interdit";
  /** Qualité sur 10 (matières et finitions) : un produit fragile se revend mal après usage. */
  quality?: number | null;
  shippingSize?: "petit" | "moyen" | "grand" | null;
}

export interface MarginSettings {
  minProfitCents: number;
  costPerSaleCents: number;
}

export const DEFAULT_MARGIN_SETTINGS: MarginSettings = { minProfitCents: 500, costPerSaleCents: 30 };

export type Verdict = "acheter" | "tester" | "eviter";

export interface MarginResult {
  /** Prix de vente retenu : relevé Vinted s'il y en a assez, sinon l'estimation. */
  saleCents: number | null;
  saleSource: "vinted" | "estimation" | null;
  profitCents: number | null;
  /** Combien de fois la mise : 1,0 = on double son argent. */
  roi: number | null;
  score: number;
  verdict: Verdict;
}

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

export function computeMargin(input: MarginInput, settings: MarginSettings = DEFAULT_MARGIN_SETTINGS): MarginResult {
  const typical = input.vintedPricesCents && input.vintedPricesCents.length >= MIN_VINTED_SAMPLE ? typicalPrice(input.vintedPricesCents) : null;
  const saleCents = typical != null ? Math.round(typical * OFFER_DISCOUNT) : input.resaleCents;
  const saleSource = typical != null ? "vinted" : input.resaleCents != null ? "estimation" : null;
  const cost = input.temuPriceCents != null ? input.temuPriceCents + (input.importCents ?? 0) : null;
  if (saleCents == null || cost == null) return { saleCents, saleSource, profitCents: null, roi: null, score: 0, verdict: input.riskLevel === "interdit" ? "eviter" : "tester" };

  const profitCents = saleCents - cost - settings.costPerSaleCents;
  const roi = cost > 0 ? profitCents / cost : null;
  const risk = input.riskLevel ?? "ok";
  const score = scoreOf({ profitCents, roi, saleCents, demand: input.demand ?? null, quality: input.quality ?? null, shippingSize: input.shippingSize ?? null, risk });
  let verdict: Verdict;
  if (risk === "interdit" || profitCents <= 0) verdict = "eviter";
  else if (
    profitCents >= settings.minProfitCents &&
    (roi == null || roi >= 0.5) &&
    (input.demand ?? 3) >= 3 &&
    (input.quality ?? 5) >= 3 &&
    risk !== "attention"
  )
    verdict = "acheter";
  else verdict = "tester";
  return { saleCents, saleSource, profitCents, roi, score, verdict };
}

/**
 * Note sur 100, d'après ce qui fait un bon achat-revente :
 *   bénéfice en euros (35 pts, plafonné à 20 €), rentabilité de la mise (15 pts, plafonnée à x3),
 *   demande (20 pts), qualité qui tient à l'usage (15 pts),
 *   prix de vente dans la zone où Vinted vend le plus vite, 15 à 30 € (10 pts),
 *   petit colis, moins cher et plus simple à envoyer (5 pts).
 * Un produit « attention » perd un tiers, un produit interdit ou à perte vaut 0.
 */
export function scoreOf(p: {
  profitCents: number;
  roi: number | null;
  saleCents?: number | null;
  demand: number | null;
  quality?: number | null;
  shippingSize?: "petit" | "moyen" | "grand" | null;
  risk: "ok" | "attention" | "interdit";
}): number {
  if (p.risk === "interdit" || p.profitCents <= 0) return 0;
  const clamp = (v: number, lo: number, hi: number) => Math.min(Math.max(v, lo), hi);
  const profitPts = Math.min(p.profitCents / 2000, 1) * 35;
  const roiPts = p.roi == null ? 7 : clamp(p.roi / 3, 0, 1) * 15;
  const demandPts = ((clamp(p.demand ?? 3, 1, 5) - 1) / 4) * 20;
  const qualityPts = ((clamp(p.quality ?? 5, 1, 10) - 1) / 9) * 15;
  const sale = p.saleCents ?? null;
  const bandPts = sale == null ? 5 : sale >= 1500 && sale <= 3000 ? 10 : sale >= 800 && sale <= 6000 ? 6 : 3;
  const shipPts = p.shippingSize === "petit" ? 5 : p.shippingSize === "grand" ? 0 : 3;
  const raw = profitPts + roiPts + demandPts + qualityPts + bandPts + shipPts;
  return Math.round(p.risk === "attention" ? raw * (2 / 3) : raw);
}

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
