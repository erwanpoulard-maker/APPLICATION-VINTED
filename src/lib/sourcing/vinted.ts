import { parsePriceToCents, typicalPrice } from "./margin";

/**
 * Relevé d'une page de recherche Vinted (fait par l'extension, à votre clic) :
 * prix, favoris et état des annonces affichées. On en tire le prix d'occasion
 * réaliste, la demande (les favoris sont le signal que les outils du marché suivent)
 * et la concurrence du neuf.
 */

export interface VintedItem {
  id: string;
  price: number;
  favs: number | null;
  condition: string;
}

export interface VintedSnapshot {
  query: string;
  at: number;
  items: VintedItem[];
}

export interface VintedSummary {
  count: number;
  /** Prix pour le calcul : annonces d'occasion s'il y en a assez, sinon toutes. */
  prices: number[];
  typicalCents: number | null;
  usedCount: number;
  /** Part d'annonces « neuf » : beaucoup de neuf = concurrence dure pour un article qui a servi. */
  newShare: number;
  /** Favoris médians par annonce (la moyenne est faussée par quelques annonces très suivies). */
  favAvg: number | null;
  /** Demande 1 à 5 d'après les favoris médians. */
  demand: number | null;
  at: number;
}

const isNew = (c: string) => /neuf/i.test(c);

/** Lit ce que l'extension envoie (ancien format : prix seuls ; nouveau : annonces détaillées). */
export function readSnapshot(raw: unknown): VintedSnapshot | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as { query?: unknown; at?: unknown; items?: unknown; prices?: unknown };
  const query = typeof r.query === "string" ? r.query.slice(0, 120) : "";
  if (!query.trim()) return null;
  const at = typeof r.at === "number" && Number.isFinite(r.at) ? r.at : Date.now();
  let items: VintedItem[] = [];
  if (Array.isArray(r.items)) {
    items = r.items
      .slice(0, 200)
      .map((i: { id?: unknown; price?: unknown; favs?: unknown; condition?: unknown }) => ({
        id: typeof i?.id === "string" ? i.id.slice(0, 20) : "",
        price: parsePriceToCents(i?.price) ?? 0,
        favs: Number.isFinite(Number(i?.favs)) && i?.favs !== "" && i?.favs != null ? Math.max(0, Math.round(Number(i.favs))) : null,
        condition: typeof i?.condition === "string" ? i.condition.slice(0, 40) : "",
      }))
      .filter((i) => i.price > 0);
  } else if (Array.isArray(r.prices)) {
    items = r.prices.slice(0, 200).map((p, k) => ({ id: String(k), price: parsePriceToCents(p) ?? 0, favs: null, condition: "" })).filter((i) => i.price > 0);
  }
  return items.length ? { query, at, items } : null;
}

export function demandFromFavs(avg: number | null): number | null {
  if (avg == null) return null;
  // Calé sur une vraie recherche Vinted (décembre 2026) : 25 % des annonces à 2 favoris, médiane 9, 75 % à 24.
  if (avg < 1) return 1;
  if (avg < 3) return 2;
  if (avg < 8) return 3;
  if (avg < 20) return 4;
  return 5;
}

export function summarize(s: VintedSnapshot): VintedSummary {
  const used = s.items.filter((i) => i.condition && !isNew(i.condition));
  const pool = used.length >= 5 ? used : s.items;
  const withFavs = s.items.filter((i) => i.favs != null);
  const favs = withFavs.map((i) => i.favs ?? 0).sort((a, b) => a - b);
  const favAvg = favs.length ? (favs.length % 2 ? favs[(favs.length - 1) / 2] : (favs[favs.length / 2 - 1] + favs[favs.length / 2]) / 2) : null;
  const known = s.items.filter((i) => i.condition);
  return {
    count: s.items.length,
    prices: pool.map((i) => i.price),
    typicalCents: typicalPrice(pool.map((i) => i.price)),
    usedCount: used.length,
    newShare: known.length ? known.filter((i) => isNew(i.condition)).length / known.length : 0,
    favAvg: favAvg != null ? Math.round(favAvg * 10) / 10 : null,
    demand: demandFromFavs(favAvg),
    at: s.at,
  };
}
