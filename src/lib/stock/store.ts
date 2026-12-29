import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import { createClient, getCurrentAccountId } from "@/lib/supabase/server";
import type { Database, Json } from "@/lib/supabase/database.types";
import { temuGoodsId } from "@/lib/sourcing/margin";
import { PUSHED, alertsFor, choixDeLAnnonce, cleanChoice, evaluate, plusPressee, type AlertKind, type StockState } from "./evaluate";
import { isStockLink } from "./link";
import { snapshotOf, type StockResult } from "./page";

type Client = SupabaseClient<Database>;
export type StockAlertRow = Database["public"]["Tables"]["stock_alerts"]["Row"];

/** Alertes comptées dans le bandeau et sur l'icône de l'extension (le prix reste dans la page). */
const URGENT = [...PUSHED];

export const STOCK_NOT_READY = "La base doit d’abord recevoir le fichier ajout-suivi-stock.sql (voir le message de la mise à jour).";

/** Client au nom de la personne connectée, ou null. */
export async function stockClient(): Promise<Client | null> {
  const supabase = await createClient();
  if (!supabase) return null;
  const { data } = await supabase.auth.getUser();
  return data.user ? supabase : null;
}

export interface WatchedForExtension {
  id: string;
  title: string;
  url: string;
  goodsId: string | null;
  choice: Record<string, string>;
  state: string;
  checkedAt: string | null;
  hours: number;
}

/** Produits suivis, toutes boutiques confondues : ce que l'extension doit vérifier. */
export async function watchlist(supabase: Client): Promise<WatchedForExtension[]> {
  const { data, error } = await supabase.rpc("stock_watchlist");
  if (error) throw new Error(STOCK_NOT_READY);
  return (data ?? [])
    .filter((p) => isStockLink(p.temu_url))
    .map((p) => ({
      id: p.id,
      title: p.title,
      url: p.temu_url!,
      goodsId: p.temu_goods_id ?? temuGoodsId(p.temu_url),
      choice: cleanChoice(p.stock_choice),
      state: p.stock_state,
      checkedAt: p.stock_checked_at,
      hours: p.check_hours,
    }));
}

/**
 * Range les relevés de l'extension : nouvel état de chaque produit et alertes quand il change.
 * Les relevés sont pris dans l'ordre où ils ont été faits.
 */
export async function recordResults(supabase: Client, results: StockResult[]): Promise<StockAlertRow[]> {
  if (!results.length) return [];
  const ids = [...new Set(results.map((r) => r.id))];
  const { data, error } = await supabase.rpc("stock_targets", { p_ids: ids });
  if (error) throw new Error(STOCK_NOT_READY);
  const targets = new Map((data ?? []).map((t) => [t.id, { ...t, stock_state: t.stock_state as StockState }]));
  const created: StockAlertRow[] = [];
  for (const r of [...results].sort((a, b) => a.at - b.at)) {
    const t = targets.get(r.id);
    if (!t) continue;
    const at = new Date(r.at).toISOString();
    if (!r.page.ok) {
      await supabase.rpc("stock_record", {
        p_id: t.id, p_checked_at: at, p_prev_state: t.stock_state, p_state: null, p_left: null, p_price_cents: null, p_snapshot: null, p_problem: r.page.problem, p_alerts: null,
      });
      continue;
    }
    let choice = cleanChoice(t.stock_choice);
    // Rien de choisi : la taille écrite sur l'annonce, dès que Temu l'affiche.
    const auto = Object.keys(choice).length ? null : choixDeLAnnonce(r.page, t.taille);
    if (auto && !(await supabase.from("sourcing_products").update({ stock_choice: auto }).eq("id", t.id)).error) {
      choice = auto;
      t.stock_choice = auto;
    }
    const next = evaluate(r.page, choice);
    // Un produit qu'on ne suit plus est encore rangé (la page a été lue), mais sans alerte.
    const drafts = t.stock_watch ? alertsFor({ state: t.stock_state, priceCents: t.stock_price_cents }, next, { title: t.title, choice, onSale: t.on_sale ?? 0 }) : [];
    const { data: alerts, error: e } = await supabase.rpc("stock_record", {
      p_id: t.id,
      p_checked_at: at,
      p_prev_state: t.stock_state,
      p_state: next.state,
      p_left: next.left,
      p_price_cents: next.priceCents,
      p_snapshot: snapshotOf(r.page, r.at) as unknown as Json,
      p_problem: null,
      p_alerts: drafts as unknown as Json,
      p_goods_id: r.page.goodsId,
    });
    if (e) throw new Error(STOCK_NOT_READY);
    created.push(...(alerts ?? []));
    targets.set(t.id, { ...t, stock_state: next.state, stock_price_cents: next.priceCents, stock_left: next.left });
  }
  return created;
}

/**
 * Les alertes à envoyer maintenant sur le téléphone. Elles sont d'abord marquées « envoyées », pour que l'horloge
 * de la base (toutes les 5 minutes) ne les renvoie pas. Sans ajout-dropshipping.sql, il n'y a pas d'horloge.
 */
export async function claimPush(supabase: Client, alerts: StockAlertRow[]): Promise<StockAlertRow[]> {
  const pushed = alerts.filter((a) => PUSHED.has(a.kind as AlertKind));
  if (!pushed.length) return [];
  const { data, error } = await supabase.from("stock_alerts").update({ pushed_at: new Date().toISOString() }).in("id", pushed.map((a) => a.id)).is("pushed_at", null).select("id");
  if (error) return pushed;
  const mine = new Set((data ?? []).map((x) => x.id));
  return pushed.filter((a) => mine.has(a.id));
}

export async function unseenAlerts(supabase: Client): Promise<number> {
  const { count, error } = await supabase.from("stock_alerts").select("id", { count: "exact", head: true }).is("seen_at", null).in("kind", URGENT);
  return error ? 0 : (count ?? 0);
}

export type StockProductRecord = Pick<
  Database["public"]["Tables"]["sourcing_products"]["Row"],
  | "id" | "title" | "image_url" | "temu_url" | "status" | "temu_price_cents" | "stock_watch" | "stock_choice" | "stock_state" | "stock_left"
  | "stock_price_cents" | "stock_snapshot" | "stock_checked_at" | "stock_since" | "stock_problem" | "stock_problem_at"
>;

/** Page « Suivi du stock » : produits de la boutique ouverte, alertes de toutes vos boutiques, réglage. */
export async function stockPage(): Promise<
  | { ready: false }
  | { ready: true; accountId: string; products: StockProductRecord[]; enVente: string[]; alerts: StockAlertRow[]; hours: number }
  | null
> {
  const supabase = await createClient();
  const accountId = await getCurrentAccountId();
  if (!supabase || !accountId) return null;
  const [products, articles, alerts, settings] = await Promise.all([
    supabase
      .from("sourcing_products")
      .select("id, title, image_url, temu_url, status, temu_price_cents, stock_watch, stock_choice, stock_state, stock_left, stock_price_cents, stock_snapshot, stock_checked_at, stock_since, stock_problem, stock_problem_at")
      .or("stock_watch.eq.true,status.in.(garde,achete)")
      .order("created_at", { ascending: false })
      .limit(300),
    supabase.from("items").select("sourcing_id").not("sourcing_id", "is", null).in("status", ["publie", "reserve"]).is("deleted_at", null),
    supabase.from("stock_alerts").select("*").order("created_at", { ascending: false }).limit(40),
    supabase.from("account_settings").select("stock_check_hours").eq("account_id", accountId).maybeSingle(),
  ]);
  if (products.error || alerts.error) return { ready: false };
  const enVente = (articles.data ?? []).flatMap((i) => (i.sourcing_id ? [i.sourcing_id] : []));
  return { ready: true, accountId, products: products.data ?? [], enVente, alerts: alerts.data ?? [], hours: settings.data?.stock_check_hours ?? 1 };
}

/** Bandeau sur toutes les pages : alertes pas encore vues (toutes boutiques), et la plus pressée. */
export async function unseenSummary(): Promise<{ count: number; latest: Pick<StockAlertRow, "title" | "body" | "kind" | "product_id"> | null }> {
  const supabase = await createClient();
  if (!supabase) return { count: 0, latest: null };
  const { data, count, error } = await supabase
    .from("stock_alerts")
    .select("title, body, kind, product_id", { count: "exact" })
    .is("seen_at", null)
    .in("kind", URGENT)
    .order("created_at", { ascending: false })
    .limit(50);
  if (error) return { count: 0, latest: null };
  return { count: count ?? 0, latest: plusPressee(data ?? []) };
}
