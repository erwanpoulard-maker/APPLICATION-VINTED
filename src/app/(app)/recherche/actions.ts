"use server";

import { refresh } from "next/cache";
import { NOT_READY, sourcingContext } from "@/lib/sourcing/store";
import { normalizeQuery, parsePriceToCents } from "@/lib/sourcing/margin";
import { parseEurosToCents } from "@/lib/money";

type Status = "nouveau" | "garde" | "ecarte" | "achete";
const STATUSES = new Set<Status>(["nouveau", "garde", "ecarte", "achete"]);

export async function setSourcingStatus(id: string, status: Status): Promise<{ error?: string }> {
  const c = await sourcingContext();
  if (!c) return { error: "Base de données non branchée." };
  if (!STATUSES.has(status)) return { error: "Statut inconnu." };
  const { error } = await c.supabase.from("sourcing_products").update({ status }).eq("id", id);
  if (error) return { error: NOT_READY };
  refresh();
  return {};
}

export async function saveBoughtPrice(id: string, raw: string): Promise<{ error?: string }> {
  const c = await sourcingContext();
  if (!c) return { error: "Base de données non branchée." };
  const cents = raw.trim() ? parseEurosToCents(raw) : null;
  if (raw.trim() && cents == null) return { error: `Montant illisible : « ${raw} »` };
  const { error } = await c.supabase.from("sourcing_products").update({ bought_price_cents: cents, ...(cents != null ? { status: "achete" } : {}) }).eq("id", id);
  if (error) return { error: NOT_READY };
  refresh();
  return {};
}

export async function deleteSourcing(ids: string[]): Promise<{ error?: string }> {
  const c = await sourcingContext();
  if (!c) return { error: "Base de données non branchée." };
  const { error } = await c.supabase.from("sourcing_products").delete().in("id", ids.slice(0, 1000));
  if (error) return { error: NOT_READY };
  refresh();
  return {};
}

export async function saveSourcingSettings(_prev: { error?: string; saved?: boolean }, formData: FormData): Promise<{ error?: string; saved?: boolean }> {
  const c = await sourcingContext();
  if (!c) return { error: "Base de données non branchée." };
  const min = parseEurosToCents(String(formData.get("min_profit") ?? ""));
  const cost = parseEurosToCents(String(formData.get("cost_per_sale") ?? ""));
  if (min == null || cost == null) return { error: "Tapez deux montants, par exemple 5 et 0,30." };
  const { error } = await c.supabase.from("account_settings").update({ sourcing_min_profit_cents: min, sourcing_cost_per_sale_cents: cost }).eq("account_id", c.accountId);
  if (error) return { error: NOT_READY };
  refresh();
  return { saved: true };
}

export interface VintedSnapshot {
  query: string;
  prices: string[] | number[];
}

/**
 * Prix relevés par l'extension sur des pages de recherche Vinted : rangés sur
 * les produits dont la recherche (ou le nom) correspond. Renvoie le nombre de produits mis à jour.
 */
export async function saveVintedSnapshots(snapshots: VintedSnapshot[]): Promise<{ error?: string; updated: number }> {
  const c = await sourcingContext();
  if (!c) return { error: "Base de données non branchée.", updated: 0 };
  const { data, error } = await c.supabase.from("sourcing_products").select("id, title, search_query");
  if (error) return { error: NOT_READY, updated: 0 };
  let updated = 0;
  for (const s of snapshots.slice(0, 50)) {
    const q = normalizeQuery(String(s.query ?? ""));
    if (!q) continue;
    const prices = (Array.isArray(s.prices) ? s.prices : []).map((p) => parsePriceToCents(p)).filter((p): p is number => p != null && p > 0).slice(0, 200);
    if (!prices.length) continue;
    const match = (data ?? []).filter((r) => normalizeQuery(r.search_query ?? "") === q || normalizeQuery(r.title) === q);
    for (const r of match) {
      const { error: e } = await c.supabase.from("sourcing_products").update({ vinted_prices_cents: prices, vinted_checked_at: new Date().toISOString() }).eq("id", r.id);
      if (!e) updated++;
    }
  }
  if (updated) refresh();
  return { updated };
}
