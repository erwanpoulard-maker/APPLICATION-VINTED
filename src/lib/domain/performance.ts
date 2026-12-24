import { beneficeNet } from "./benefice";

/**
 * Performance des annonces et bilan des ventes. Les vues et favoris sont ceux
 * que l'utilisateur recopie depuis Vinted : Vendia ne lit jamais Vinted. Le
 * conseil dit quoi faire ; c'est l'utilisateur qui le fait, sur Vinted.
 */

const DAY = 24 * 3600 * 1000;

export interface Snapshot {
  /** AAAA-MM-JJ */
  date: string;
  views: number | null;
  favorites: number | null;
}

export type VerdictKind = "trop_tot" | "a_saisir" | "hesitent" | "pas_aimee" | "peu_vue" | "ca_vit";

export interface Verdict {
  kind: VerdictKind;
  label: string;
  advice: string;
  /** Couleur du badge. */
  tone: "neutral" | "good" | "warn" | "bad";
}

export interface PerformanceInput {
  listedAt: string | null;
  snapshots: Snapshot[];
  nowMs: number;
}

export interface Performance {
  daysOnline: number | null;
  views: number | null;
  favorites: number | null;
  /** Vues gagnées par jour depuis le relevé précédent (null si un seul relevé). */
  viewsPerDay: number | null;
  /** Favoris pour 100 vues. */
  favRate: number | null;
  verdict: Verdict;
}

const VERDICTS: Record<VerdictKind, Omit<Verdict, "kind">> = {
  trop_tot: { label: "Trop tôt", tone: "neutral", advice: "En ligne depuis moins de 3 jours : on attend avant de juger." },
  a_saisir: { label: "Chiffres à noter", tone: "neutral", advice: "Recopiez ses vues et favoris depuis Vinted pour avoir un conseil." },
  hesitent: {
    label: "Des gens hésitent",
    tone: "good",
    advice: "Plusieurs favoris mais pas de vente : une petite baisse (vers votre prix visé) peut les décider. Elle se fait sur Vinted.",
  },
  pas_aimee: {
    label: "Vue mais pas aimée",
    tone: "warn",
    advice: "Beaucoup de vues, presque pas de favoris : la photo 1 ou le prix ne convainc pas. Changez la photo principale ou rapprochez le prix du marché.",
  },
  peu_vue: {
    label: "Peu vue",
    tone: "bad",
    advice: "Peu de vues : vérifiez le titre (marque, type, couleur, taille), la catégorie et la photo 1. Si rien ne bouge, republiez-la vous-même (rappel du cycle de vie).",
  },
  ca_vit: { label: "Ça vit", tone: "good", advice: "Elle est vue et aimée : patiente, ne touche à rien pour l’instant." },
};

const verdict = (kind: VerdictKind): Verdict => ({ kind, ...VERDICTS[kind] });

export function daysBetween(fromIso: string, nowMs: number): number {
  return Math.max(0, Math.floor((nowMs - new Date(fromIso).getTime()) / DAY));
}

/** Calcule les chiffres d'une annonce et le conseil qui va avec. */
export function analyzeListing({ listedAt, snapshots, nowMs }: PerformanceInput): Performance {
  const daysOnline = listedAt ? daysBetween(listedAt, nowMs) : null;
  const sorted = [...snapshots].filter((s) => s.views != null || s.favorites != null).sort((a, b) => a.date.localeCompare(b.date));
  const last = sorted.at(-1) ?? null;
  const prev = sorted.length > 1 ? sorted.at(-2)! : null;
  const views = last?.views ?? null;
  const favorites = last?.favorites ?? null;
  let viewsPerDay: number | null = null;
  if (last && prev && last.views != null && prev.views != null) {
    const days = Math.max(1, Math.round((Date.parse(last.date) - Date.parse(prev.date)) / DAY));
    viewsPerDay = Math.max(0, Math.round(((last.views - prev.views) / days) * 10) / 10);
  }
  const favRate = views && favorites != null ? Math.round((favorites / views) * 1000) / 10 : null;

  let kind: VerdictKind;
  if (daysOnline != null && daysOnline < 3) kind = "trop_tot";
  else if (views == null && favorites == null) kind = "a_saisir";
  else if ((favorites ?? 0) >= 3) kind = "hesitent";
  else if ((views ?? 0) >= 60 && (favRate ?? 0) < 2) kind = "pas_aimee";
  else if ((views ?? 0) < 25 && (daysOnline ?? 7) >= 7) kind = "peu_vue";
  else kind = "ca_vit";

  return { daysOnline, views, favorites, viewsPerDay, favRate, verdict: verdict(kind) };
}

/** Ordre d'affichage : ce qui demande une action d'abord. */
export const VERDICT_ORDER: VerdictKind[] = ["hesitent", "pas_aimee", "peu_vue", "a_saisir", "ca_vit", "trop_tot"];

/** « 1 234 » → 1234 ; vide → null ; illisible → undefined. */
export function parseCount(raw: string): number | null | undefined {
  const t = raw.replace(/[\s  ]/g, "");
  if (!t) return null;
  if (!/^\d{1,7}$/.test(t)) return undefined;
  return Number(t);
}

// ---------------------------------------------------------------- Bilan

export interface SoldRow {
  category: string | null;
  brand: string | null;
  saleCents: number;
  purchaseCents: number | null;
  feesCents?: number;
  shippingCents?: number;
  /** Première mise en vente. */
  listedAt: string | null;
  soldAt: string;
}

export interface StockRow {
  category: string | null;
  brand: string | null;
  purchaseCents: number | null;
  listedAt: string | null;
}

export interface GroupStats {
  name: string;
  sold: number;
  inStock: number;
  revenueCents: number;
  /** Bénéfice sur les ventes dont le prix d'achat est connu. */
  profitCents: number;
  /** Ventes sans prix d'achat : bénéfice incomplet. */
  unknownCost: number;
  /** Jours moyens entre la mise en vente et la vente. */
  avgDaysToSell: number | null;
  /** % des articles de ce groupe déjà vendus. */
  sellThrough: number;
  stockCostCents: number;
}

/** Regroupe ventes et stock par catégorie ou par marque, du plus rentable au moins rentable. */
export function groupStats(sold: SoldRow[], stock: StockRow[], by: "category" | "brand"): GroupStats[] {
  const map = new Map<string, GroupStats & { daysSum: number; daysN: number }>();
  const get = (raw: string | null) => {
    const name = raw?.trim() || (by === "brand" ? "Sans marque" : "Sans catégorie");
    let g = map.get(name);
    if (!g) {
      g = { name, sold: 0, inStock: 0, revenueCents: 0, profitCents: 0, unknownCost: 0, avgDaysToSell: null, sellThrough: 0, stockCostCents: 0, daysSum: 0, daysN: 0 };
      map.set(name, g);
    }
    return g;
  };
  for (const s of sold) {
    const g = get(s[by]);
    g.sold++;
    g.revenueCents += s.saleCents;
    const net = beneficeNet(s);
    if (net != null) g.profitCents += net;
    else g.unknownCost++;
    if (s.listedAt) {
      g.daysSum += Math.max(0, (Date.parse(s.soldAt) - Date.parse(s.listedAt)) / DAY);
      g.daysN++;
    }
  }
  for (const s of stock) {
    const g = get(s[by]);
    g.inStock++;
    g.stockCostCents += s.purchaseCents ?? 0;
  }
  return [...map.values()]
    .map(({ daysSum, daysN, ...g }) => ({
      ...g,
      avgDaysToSell: daysN ? Math.round(daysSum / daysN) : null,
      sellThrough: g.sold + g.inStock ? Math.round((g.sold / (g.sold + g.inStock)) * 100) : 0,
    }))
    .sort((a, b) => b.profitCents - a.profitCents || b.sold - a.sold || a.name.localeCompare(b.name));
}

export interface StockAge {
  label: string;
  count: number;
  costCents: number;
}

/** Âge du stock en vente : ce qui dort depuis longtemps immobilise de l'argent. */
export function stockAges(stock: StockRow[], nowMs: number): StockAge[] {
  const buckets: StockAge[] = [
    { label: "moins de 2 semaines", count: 0, costCents: 0 },
    { label: "2 à 4 semaines", count: 0, costCents: 0 },
    { label: "1 à 3 mois", count: 0, costCents: 0 },
    { label: "plus de 3 mois", count: 0, costCents: 0 },
  ];
  for (const s of stock) {
    if (!s.listedAt) continue;
    const d = daysBetween(s.listedAt, nowMs);
    const b = d < 14 ? 0 : d < 28 ? 1 : d < 90 ? 2 : 3;
    buckets[b].count++;
    buckets[b].costCents += s.purchaseCents ?? 0;
  }
  return buckets;
}
