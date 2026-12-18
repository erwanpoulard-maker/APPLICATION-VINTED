import "server-only";

import { createClient, getCurrentAccountId } from "@/lib/supabase/server";
import type { Database } from "@/lib/supabase/database.types";
import { brandRisk, computeMargin, DEFAULT_MARGIN_SETTINGS, normalizeQuery, parsePriceToCents, temuGoodsId, type MarginSettings } from "./margin";
import type { ResaleEstimate, SourcingIdea } from "./agents";

export type SourcingRow = Database["public"]["Tables"]["sourcing_products"]["Row"];
type Insert = Database["public"]["Tables"]["sourcing_products"]["Insert"];

export const NOT_READY = "La base doit d’abord recevoir le fichier ajout-recherche-produits.sql (voir le message de la mise à jour).";

export async function sourcingContext() {
  const supabase = await createClient();
  const accountId = await getCurrentAccountId();
  return supabase && accountId ? { supabase, accountId } : null;
}

export async function readSettings(): Promise<MarginSettings> {
  const c = await sourcingContext();
  if (!c) return DEFAULT_MARGIN_SETTINGS;
  const { data, error } = await c.supabase.from("account_settings").select("sourcing_min_profit_cents, sourcing_cost_per_sale_cents").eq("account_id", c.accountId).maybeSingle();
  if (error || !data) return DEFAULT_MARGIN_SETTINGS;
  return { minProfitCents: data.sourcing_min_profit_cents, costPerSaleCents: data.sourcing_cost_per_sale_cents };
}

export async function listSourcing() {
  const c = await sourcingContext();
  if (!c) return { rows: [] as (SourcingRow & { margin: ReturnType<typeof computeMargin> })[], settings: DEFAULT_MARGIN_SETTINGS, dbReady: false };
  const [{ data, error }, settings] = await Promise.all([
    c.supabase.from("sourcing_products").select("*").order("created_at", { ascending: false }).limit(1000),
    readSettings(),
  ]);
  if (error) return { rows: [], settings, dbReady: false };
  const rows = (data ?? []).map((r) => ({
    ...r,
    margin: computeMargin(
      {
        temuPriceCents: r.bought_price_cents ?? r.temu_price_cents,
        resaleCents: r.resale_cents,
        vintedPricesCents: r.vinted_prices_cents,
        demand: r.demand,
        riskLevel: r.risk_level as "ok" | "attention" | "interdit",
      },
      settings,
    ),
  }));
  return { rows, settings, dbReady: true };
}

const eur = (v: number | null | undefined) => (v == null || !Number.isFinite(v) || v < 0 ? null : Math.round(v * 100));
const short = (v: string | null | undefined, max: number) => (v ? v.trim().slice(0, max) || null : null);

function brandGuard(title: string, risk: string, note: string | null) {
  const brand = brandRisk(title);
  if (!brand) return { risk_level: risk, risk_note: note };
  return { risk_level: "interdit", risk_note: `Cite la marque « ${brand} » : sur Temu c’est une copie, interdite sur Vinted.` };
}

function fromIdea(idea: SourcingIdea | ResaleEstimate) {
  const risk = brandGuard(idea.title, idea.risk_level, short(idea.risk_note, 300));
  return {
    category: short(idea.category, 60),
    search_query: short(idea.search_query, 120),
    resale_low_cents: eur(idea.resale_low_eur),
    resale_high_cents: eur(idea.resale_high_eur),
    resale_cents: eur(idea.resale_eur),
    demand: Math.min(5, Math.max(1, Math.round(idea.demand))),
    sell_speed: short(idea.sell_speed, 60),
    reasoning: short(idea.reasoning, 600),
    analyzed_at: new Date().toISOString(),
    ...risk,
  };
}

/** Idées du chasseur de tendances : déjà analysées. */
export async function insertIdeas(ideas: SourcingIdea[]): Promise<number> {
  const c = await sourcingContext();
  if (!c) throw new Error(NOT_READY);
  const rows: Insert[] = ideas
    .filter((i) => i.title.trim())
    .map((i) => ({ account_id: c.accountId, source: "tendances", title: i.title.trim().slice(0, 200), temu_price_cents: eur(i.temu_price_eur), ...fromIdea(i) }));
  if (!rows.length) return 0;
  const { error } = await c.supabase.from("sourcing_products").insert(rows);
  if (error) throw new Error(NOT_READY);
  return rows.length;
}

export interface RawProduct {
  title: string;
  price?: unknown;
  url?: string | null;
  image?: string | null;
  sales?: string | null;
}

/** Produits venus de Temu (page capturée, captures d'écran, saisie) : à analyser ensuite. Renvoie les nouveaux. */
export async function insertRawProducts(products: RawProduct[], source: "temu" | "capture" | "saisie"): Promise<{ added: number; skipped: number }> {
  const c = await sourcingContext();
  if (!c) throw new Error(NOT_READY);
  const seen = new Set<string>();
  const rows: Insert[] = [];
  for (const p of products) {
    const title = typeof p.title === "string" ? p.title.replace(/\s+/g, " ").trim().slice(0, 200) : "";
    if (!title) continue;
    const url = typeof p.url === "string" && /^https:\/\/([a-z0-9-]+\.)*temu\.com\//i.test(p.url) ? p.url.split("?")[0].slice(0, 500) : null;
    const goods = temuGoodsId(url);
    const key = goods ?? normalizeQuery(title);
    if (seen.has(key)) continue;
    seen.add(key);
    const image = typeof p.image === "string" && /^https:\/\//.test(p.image) ? p.image.slice(0, 500) : null;
    rows.push({
      account_id: c.accountId,
      source,
      title,
      temu_url: url,
      temu_goods_id: goods,
      image_url: image,
      temu_price_cents: parsePriceToCents(p.price),
      temu_sales: short(typeof p.sales === "string" ? p.sales : null, 60),
      ...brandGuard(title, "ok", null),
    });
  }
  if (!rows.length) return { added: 0, skipped: products.length };
  // Un produit Temu déjà dans la liste n'est pas réimporté.
  const goodsIds = rows.map((r) => r.temu_goods_id).filter((g): g is string => !!g);
  let fresh = rows;
  if (goodsIds.length) {
    const { data, error } = await c.supabase.from("sourcing_products").select("temu_goods_id").in("temu_goods_id", goodsIds);
    if (error) throw new Error(NOT_READY);
    const known = new Set((data ?? []).map((d) => d.temu_goods_id));
    fresh = rows.filter((r) => !r.temu_goods_id || !known.has(r.temu_goods_id));
  }
  if (fresh.length) {
    const { error } = await c.supabase.from("sourcing_products").insert(fresh);
    if (error) throw new Error(NOT_READY);
  }
  return { added: fresh.length, skipped: products.length - fresh.length };
}

/** Produits pas encore estimés (les plus récents d'abord). */
export async function pendingProducts(limit: number, ids?: string[]) {
  const c = await sourcingContext();
  if (!c) throw new Error(NOT_READY);
  let q = c.supabase.from("sourcing_products").select("id, title, temu_price_cents, temu_sales, risk_level, risk_note").order("created_at", { ascending: false }).limit(limit);
  q = ids?.length ? q.in("id", ids) : q.is("analyzed_at", null);
  const { data, error } = await q;
  if (error) throw new Error(NOT_READY);
  return data ?? [];
}

export async function countPending(): Promise<number> {
  const c = await sourcingContext();
  if (!c) return 0;
  const { count } = await c.supabase.from("sourcing_products").select("id", { count: "exact", head: true }).is("analyzed_at", null);
  return count ?? 0;
}

export async function saveEstimates(rows: { id: string; title: string; risk_level: string; risk_note: string | null }[], estimates: ResaleEstimate[]) {
  const c = await sourcingContext();
  if (!c) throw new Error(NOT_READY);
  const byIndex = new Map(estimates.map((e) => [e.index, e]));
  await Promise.all(
    rows.map((row, i) => {
      const e = byIndex.get(i);
      // Sans réponse pour ce produit : on le marque analysé quand même, pour ne pas boucler dessus.
      // Le nom court de l'estimation remplace le long titre Temu ; la marque a déjà été vérifiée sur ce dernier.
      const patch = e ? { ...fromIdea({ ...e, title: row.title }), title: e.title.trim().slice(0, 200) || row.title } : { analyzed_at: new Date().toISOString() };
      // Une marque repérée à l'import reste interdite, quoi qu'en dise l'estimation.
      if (row.risk_level === "interdit") Object.assign(patch, { risk_level: "interdit", risk_note: row.risk_note });
      return c.supabase.from("sourcing_products").update(patch).eq("id", row.id);
    }),
  );
}
