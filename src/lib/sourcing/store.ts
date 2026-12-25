import "server-only";

import { createClient, getCurrentAccountId } from "@/lib/supabase/server";
import type { Database } from "@/lib/supabase/database.types";
import { brandRisk, computeMargin, DEFAULT_MARGIN_SETTINGS, normalizeQuery, parsePriceToCents, temuGoodsId, type MarginSettings } from "./margin";
import type { DeepAnalysis, ResaleEstimate, SourcingIdea } from "./agents";
import { blendQuality, materialQuality, tierOf, type QualityTier } from "./quality";
import { readSnapshot, summarize, type VintedSummary } from "./vinted";
import { readCaptures, readFacts, type ProductFacts } from "./listing";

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
  if (!c) return { rows: [] as (SourcingRow & { margin: ReturnType<typeof computeMargin>; vinted: VintedSummary | null })[], settings: DEFAULT_MARGIN_SETTINGS, dbReady: false };
  const [{ data, error }, settings] = await Promise.all([
    c.supabase.from("sourcing_products").select("*").order("created_at", { ascending: false }).limit(1000),
    readSettings(),
  ]);
  if (error) return { rows: [], settings, dbReady: false };
  const rows = (data ?? []).map((r) => {
    const snap = readSnapshot(r.vinted_snapshot);
    const vinted: VintedSummary | null = snap ? summarize(snap) : null;
    // Demande : l'avis de l'IA, corrigé par les favoris réellement vus sur Vinted.
    const demand = vinted?.demand != null && vinted.count >= 5 ? (r.demand != null ? Math.round((r.demand + vinted.demand) / 2) : vinted.demand) : r.demand;
    return {
      ...r,
      vinted,
      margin: computeMargin(
        {
          temuPriceCents: r.bought_price_cents ?? r.temu_price_cents,
          resaleCents: r.resale_cents,
          vintedPricesCents: vinted?.prices ?? r.vinted_prices_cents,
          demand,
          riskLevel: r.risk_level as "ok" | "attention" | "interdit",
          quality: r.quality_score,
          shippingSize: r.shipping_size as "petit" | "moyen" | "grand" | null,
        },
        settings,
      ),
    };
  });
  return { rows, settings, dbReady: true };
}

/** Suite d'un produit vers son annonce : captures affichables, faits lus, article créé. */
export interface ListingProgress {
  captures: { path: string; sha: string; url: string | null }[];
  facts: ProductFacts | null;
  item: { id: string; code: string; status: string; photoCount: number } | null;
}

/** Vide si la base n'a pas encore reçu ajout-produit-vers-annonce.sql. */
export async function listingProgress(rows: SourcingRow[]): Promise<Map<string, ListingProgress>> {
  const out = new Map<string, ListingProgress>();
  const c = await sourcingContext();
  if (!c || !rows.length || !("captures" in rows[0])) return out;
  const captures = new Map(rows.map((r) => [r.id, readCaptures(r.captures)]));
  const paths = [...captures.values()].flat().map((x) => x.path);
  const itemIds = rows.flatMap((r) => (r.item_id ? [r.item_id] : []));
  const [signed, items] = await Promise.all([
    paths.length ? c.supabase.storage.from("photos").createSignedUrls(paths, 3600) : null,
    itemIds.length ? c.supabase.from("items").select("id, code, status").in("id", itemIds).is("deleted_at", null) : null,
  ]);
  const counts = new Map<string, number>();
  if (itemIds.length) {
    const { data } = await c.supabase.from("photos").select("item_id").in("item_id", itemIds).neq("state", "corbeille");
    for (const p of data ?? []) if (p.item_id) counts.set(p.item_id, (counts.get(p.item_id) ?? 0) + 1);
  }
  const urls = new Map((signed?.data ?? []).map((s) => [s.path, s.signedUrl]));
  const byId = new Map((items?.data ?? []).map((i) => [i.id, i]));
  for (const r of rows) {
    const item = r.item_id ? byId.get(r.item_id) : undefined;
    out.set(r.id, {
      captures: captures.get(r.id)!.map((x) => ({ ...x, url: urls.get(x.path) ?? null })),
      facts: readFacts(r.capture_facts),
      item: item ? { ...item, photoCount: counts.get(item.id) ?? 0 } : null,
    });
  }
  return out;
}

const eur = (v: number | null | undefined) => (v == null || !Number.isFinite(v) || v < 0 ? null : Math.round(v * 100));
const short = (v: string | null | undefined, max: number) => (v ? v.trim().slice(0, max) || null : null);

function brandGuard(title: string, risk: string, note: string | null) {
  const brand = brandRisk(title);
  if (!brand) return { risk_level: risk, risk_note: note };
  return { risk_level: "interdit", risk_note: `Cite la marque « ${brand} » : sur Temu c’est une copie, interdite sur Vinted.` };
}

const TIERS = new Set<QualityTier>(["tres_bas", "entree", "milieu", "bon", "premium"]);
const SIZES = new Set(["petit", "moyen", "grand"]);

/** Qualité finale : composition lue sur Temu (calcul) d'abord, sinon matières devinées par l'IA, affinée par sa note. */
function qualityFields(idea: SourcingIdea | ResaleEstimate, specs: string | null) {
  const fromMaterials = materialQuality(specs) ?? materialQuality(idea.materials);
  const ai = Number.isFinite(idea.quality_score) ? Math.min(10, Math.max(1, Math.round(idea.quality_score))) : null;
  const score = blendQuality(fromMaterials?.score ?? null, ai);
  const tier = score != null && fromMaterials ? tierOf(score) : TIERS.has(idea.quality_tier) ? idea.quality_tier : score != null ? tierOf(score) : null;
  return {
    materials: short(fromMaterials ? fromMaterials.fibers.map((f) => `${Math.round(f.share)} % ${f.label}`).join(", ") : idea.materials, 200),
    quality_score: score,
    quality_tier: tier,
    quality_note: short([idea.quality_note, fromMaterials?.summary].filter(Boolean).join(" — "), 700),
    durability: short(idea.durability, 300),
    season: short(idea.season, 80),
    shipping_size: SIZES.has(idea.shipping_size) ? idea.shipping_size : null,
  };
}

function fromIdea(idea: SourcingIdea | ResaleEstimate, specs: string | null = null) {
  const risk = brandGuard(idea.title, idea.risk_level, short(idea.risk_note, 300));
  return {
    ...qualityFields(idea, specs),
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
  rating?: unknown;
  reviews?: unknown;
  specs?: string | null;
}

/** Produits venus de Temu (page capturée, captures d'écran, saisie) : à analyser ensuite. Renvoie les nouveaux. */
export async function insertRawProducts(products: RawProduct[], source: "temu" | "capture" | "saisie"): Promise<{ added: number; skipped: number }> {
  const c = await sourcingContext();
  if (!c) throw new Error(NOT_READY);
  const seen = new Set<string>();
  const rows: Insert[] = [];
  for (const p of products) {
    const title = typeof p?.title === "string" ? p.title.replace(/\s+/g, " ").trim().slice(0, 200) : "";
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
      temu_rating: Number.isFinite(Number(p.rating)) && Number(p.rating) > 0 && Number(p.rating) <= 5 ? Math.round(Number(p.rating) * 10) / 10 : null,
      temu_reviews: Number.isFinite(Number(p.reviews)) && Number(p.reviews) >= 0 ? Math.round(Number(p.reviews)) : null,
      temu_specs: short(typeof p.specs === "string" ? p.specs.replace(/\s+/g, " ") : null, 2000),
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
    // Déjà connu mais revenu avec sa fiche technique (page produit ouverte) : on la range et on refera l'estimation.
    for (const r of rows.filter((r) => r.temu_goods_id && known.has(r.temu_goods_id) && r.temu_specs)) {
      await c.supabase.from("sourcing_products").update({ temu_specs: r.temu_specs, analyzed_at: null }).eq("temu_goods_id", r.temu_goods_id!).is("temu_specs", null);
    }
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
  let q = c.supabase.from("sourcing_products").select("id, title, temu_price_cents, temu_sales, temu_rating, temu_reviews, temu_specs, risk_level, risk_note").order("created_at", { ascending: false }).limit(limit);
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

export async function saveEstimates(rows: { id: string; title: string; temu_specs: string | null; risk_level: string; risk_note: string | null }[], estimates: ResaleEstimate[]) {
  const c = await sourcingContext();
  if (!c) throw new Error(NOT_READY);
  const byIndex = new Map(estimates.map((e) => [e.index, e]));
  await Promise.all(
    rows.map((row, i) => {
      const e = byIndex.get(i);
      // Sans réponse pour ce produit : on le marque analysé quand même, pour ne pas boucler dessus.
      // Le nom court de l'estimation remplace le long titre Temu ; la marque a déjà été vérifiée sur ce dernier.
      const patch = e ? { ...fromIdea({ ...e, title: row.title }, row.temu_specs), title: e.title.trim().slice(0, 200) || row.title } : { analyzed_at: new Date().toISOString() };
      // Une marque repérée à l'import reste interdite, quoi qu'en dise l'estimation.
      if (row.risk_level === "interdit") Object.assign(patch, { risk_level: "interdit", risk_note: row.risk_note });
      return c.supabase.from("sourcing_products").update(patch).eq("id", row.id);
    }),
  );
}

/** Relevés Vinted envoyés par l'extension : rangés sur les produits dont la recherche (ou le nom) correspond. */
export async function saveSnapshots(raw: unknown[]): Promise<number> {
  const c = await sourcingContext();
  if (!c) throw new Error(NOT_READY);
  const { data, error } = await c.supabase.from("sourcing_products").select("id, title, search_query");
  if (error) throw new Error(NOT_READY);
  let updated = 0;
  for (const r of raw.slice(0, 50)) {
    const snap = readSnapshot(r);
    if (!snap) continue;
    const q = normalizeQuery(snap.query);
    const sum = summarize(snap);
    for (const row of (data ?? []).filter((d) => normalizeQuery(d.search_query ?? "") === q || normalizeQuery(d.title) === q)) {
      const { error: e } = await c.supabase
        .from("sourcing_products")
        .update({ vinted_snapshot: JSON.parse(JSON.stringify(snap)), vinted_prices_cents: sum.prices, vinted_checked_at: new Date(snap.at).toISOString() })
        .eq("id", row.id);
      if (!e) updated++;
    }
  }
  return updated;
}

export async function productForDeep(id: string) {
  const c = await sourcingContext();
  if (!c) throw new Error(NOT_READY);
  const { data, error } = await c.supabase.from("sourcing_products").select("*").eq("id", id).maybeSingle();
  if (error) throw new Error(NOT_READY);
  return data;
}

export async function saveDeep(row: SourcingRow, deep: DeepAnalysis) {
  const c = await sourcingContext();
  if (!c) throw new Error(NOT_READY);
  const q = deep.quality;
  const fromMaterials = materialQuality(row.temu_specs) ?? materialQuality(q.materials);
  const score = blendQuality(fromMaterials?.score ?? null, Number.isFinite(q.score) ? Math.min(10, Math.max(1, Math.round(q.score))) : null);
  const m = deep.market;
  const patch = {
    deep_analysis: JSON.parse(JSON.stringify(deep)),
    deep_at: new Date().toISOString(),
    quality_score: score,
    quality_tier: score != null && fromMaterials ? tierOf(score) : TIERS.has(q.tier) ? q.tier : row.quality_tier,
    materials: short(q.materials, 200) ?? row.materials,
    quality_note: short(`${q.vs_mid_market} ${q.vs_premium}`, 700),
    durability: short(q.durability, 300),
    season: short(m.season, 80) ?? row.season,
    shipping_size: SIZES.has(deep.shipping_size) ? deep.shipping_size : row.shipping_size,
    resale_low_cents: eur(m.resale_low_eur) ?? row.resale_low_cents,
    resale_cents: eur(m.resale_eur) ?? row.resale_cents,
    resale_high_cents: eur(m.resale_high_eur) ?? row.resale_high_cents,
    demand: Number.isFinite(m.demand) ? Math.min(5, Math.max(1, Math.round(m.demand))) : row.demand,
    analyzed_at: row.analyzed_at ?? new Date().toISOString(),
  };
  const { error } = await c.supabase.from("sourcing_products").update(patch).eq("id", row.id);
  if (error) throw new Error(NOT_READY);
}
