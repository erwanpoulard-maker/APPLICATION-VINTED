"use server";

import { refresh } from "next/cache";
import { NOT_READY, saveSnapshots, sourcingContext } from "@/lib/sourcing/store";
import { parseEurosToCents } from "@/lib/money";
import { computeMargin } from "@/lib/sourcing/margin";
import { askingPriceCents, isUsedCondition, readCaptures } from "@/lib/sourcing/listing";
import { readSnapshot, summarize } from "@/lib/sourcing/vinted";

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

const LISTING_NOT_READY = "La base doit d’abord recevoir le fichier ajout-produit-vers-annonce.sql.";

/**
 * Le produit est reçu et a servi : crée son article (prix d'achat, prix conseillé),
 * ou rend celui déjà commencé. Les photos et le texte viennent ensuite.
 */
export async function startListing(id: string, condition: string, used: boolean): Promise<{ error?: string; itemId?: string; code?: string }> {
  const c = await sourcingContext();
  if (!c) return { error: "Base de données non branchée." };
  if (used !== true || !isUsedCondition(condition)) return { error: "Vinted interdit de revendre du neuf acheté pour ça : cochez la case quand l’article a servi." };
  const { data: p, error } = await c.supabase.from("sourcing_products").select("*").eq("id", id).maybeSingle();
  if (error) return { error: LISTING_NOT_READY };
  if (!p) return { error: "Produit introuvable." };
  if (!("item_id" in p)) return { error: LISTING_NOT_READY };
  if (p.risk_level === "interdit") return { error: p.risk_note ?? "Ce produit est interdit sur Vinted." };
  if (p.item_id) {
    const { data: existing } = await c.supabase.from("items").select("id, code").eq("id", p.item_id).is("deleted_at", null).maybeSingle();
    if (existing) {
      await c.supabase.from("items").update({ condition }).eq("id", existing.id);
      return { itemId: existing.id, code: existing.code };
    }
  }
  const cost = p.bought_price_cents ?? p.temu_price_cents;
  const snap = readSnapshot(p.vinted_snapshot);
  const sale = computeMargin({ temuPriceCents: cost, resaleCents: p.resale_cents, vintedPricesCents: snap ? summarize(snap).prices : p.vinted_prices_cents }).saleCents;
  const { data: item, error: itemError } = await c.supabase
    .from("items")
    .insert({ account_id: c.accountId, status: "brouillon", title: p.title, condition, purchase_price_cents: cost, purchase_source: "Temu", target_price_cents: sale })
    .select("id, code")
    .single();
  if (itemError || !item) return { error: "L’article n’a pas pu être créé. Réessayez." };
  const { error: linkError } = await c.supabase.from("sourcing_products").update({ item_id: item.id }).eq("id", id);
  if (linkError) {
    await c.supabase.from("items").update({ deleted_at: new Date().toISOString() }).eq("id", item.id);
    return { error: LISTING_NOT_READY };
  }
  if (cost != null) await c.supabase.from("price_history").insert({ item_id: item.id, price_cents: cost, kind: "achat" });
  const price = askingPriceCents(sale);
  if (price != null) await c.supabase.from("price_history").insert({ item_id: item.id, price_cents: price, kind: "estimation" });
  return { itemId: item.id, code: item.code };
}

export async function removeCapture(id: string, path: string): Promise<{ error?: string }> {
  const c = await sourcingContext();
  if (!c) return { error: "Base de données non branchée." };
  const { data } = await c.supabase.from("sourcing_products").select("captures").eq("id", id).maybeSingle();
  const list = readCaptures(data?.captures);
  if (!list.some((x) => x.path === path)) return {};
  const { error } = await c.supabase.from("sourcing_products").update({ captures: list.filter((x) => x.path !== path).map((x) => ({ path: x.path, sha: x.sha })) }).eq("id", id);
  if (error) return { error: "Capture non retirée, réessayez." };
  await c.supabase.storage.from("photos").remove([path]);
  refresh();
  return {};
}
