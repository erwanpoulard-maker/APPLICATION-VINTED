"use server";

import { refresh } from "next/cache";
import { NOT_READY, saveSnapshots, sourcingContext } from "@/lib/sourcing/store";
import { parseEurosToCents } from "@/lib/money";

type Status = "nouveau" | "garde" | "ecarte" | "achete";
const STATUSES = new Set<Status>(["nouveau", "garde", "ecarte", "achete"]);

export async function setSourcingStatus(id: string, status: Status): Promise<{ error?: string }> {
  const c = await sourcingContext();
  if (!c) return { error: "Base de données non branchée." };
  if (!STATUSES.has(status)) return { error: "Statut inconnu." };
  const { error } = await c.supabase.from("sourcing_products").update({ status }).eq("id", id);
  if (error) return { error: NOT_READY };
  // Gardé = choisi pour être vendu : son stock Temu est suivi (page « Suivi du stock »). Écarté : plus de suivi.
  // Séparé du statut : sans le fichier ajout-suivi-stock.sql, la colonne manque mais le statut est bien enregistré.
  if (status === "garde" || status === "ecarte") await c.supabase.from("sourcing_products").update({ stock_watch: status === "garde" }).eq("id", id);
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

/** Relevés Vinted faits par l'extension (prix, favoris, état des annonces). Renvoie le nombre de produits mis à jour. */
export async function saveVintedSnapshots(snapshots: unknown[]): Promise<{ error?: string; updated: number }> {
  try {
    const updated = await saveSnapshots(Array.isArray(snapshots) ? snapshots : []);
    if (updated) refresh();
    return { updated };
  } catch {
    return { error: NOT_READY, updated: 0 };
  }
}
