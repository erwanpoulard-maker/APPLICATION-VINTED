"use server";

import { refresh } from "next/cache";
import { createClient, getCurrentAccountId } from "@/lib/supabase/server";
import { bulkPrice, splitEvenly, type PriceOp } from "@/lib/domain/bulk-edit";
import { CONDITION_LABELS, type ItemCondition } from "@/lib/domain/status";

export interface BulkInput {
  ids: string[];
  price?: { op: PriceOp; value: number } | null;
  storage?: string | null;
  condition?: ItemCondition | null;
  brand?: string | null;
  purchase?: { mode: "chacun" | "repartir"; cents: number } | null;
}

export interface BulkResult {
  error?: string;
  changed?: number;
  notes?: string[];
}

/** Applique les mêmes changements à tous les articles cochés, dans Vendia seulement. */
export async function bulkEdit(input: BulkInput): Promise<BulkResult> {
  const supabase = await createClient();
  const accountId = await getCurrentAccountId();
  if (!supabase || !accountId) return { error: "Base de données non branchée." };
  const ids = [...new Set(input.ids)].slice(0, 500);
  if (!ids.length) return { error: "Cochez au moins un article." };
  const notes: string[] = [];
  const touched = new Set<string>();

  // Champs simples, identiques pour tous.
  const fields: { storage_location?: string | null; condition?: ItemCondition; brand_id?: string | null } = {};
  if (input.storage != null) fields.storage_location = input.storage.trim() || null;
  if (input.condition) {
    if (!(input.condition in CONDITION_LABELS)) return { error: "État inconnu." };
    fields.condition = input.condition;
  }
  if (input.brand != null && input.brand.trim()) {
    const name = input.brand.trim();
    const { data: brand, error } = await supabase
      .from("brands")
      .upsert({ account_id: accountId, name, normalized: name.toLowerCase() }, { onConflict: "account_id,normalized" })
      .select("id")
      .single();
    if (error || !brand) return { error: "Impossible d’enregistrer la marque." };
    fields.brand_id = brand.id;
  }
  if (Object.keys(fields).length) {
    const { error } = await supabase.from("items").update(fields).in("id", ids);
    if (error) return { error: "Modifications non enregistrées, réessayez." };
    ids.forEach((id) => touched.add(id));
  }

  // Prix d'achat : le même pour chacun, ou un total réparti.
  if (input.purchase && input.purchase.cents >= 0) {
    const amounts = input.purchase.mode === "repartir" ? splitEvenly(input.purchase.cents, ids.length) : ids.map(() => input.purchase!.cents);
    for (const [i, id] of ids.entries()) {
      const { error } = await supabase.from("items").update({ purchase_price_cents: amounts[i] }).eq("id", id);
      if (error) return { error: "Prix d’achat non enregistré, réessayez." };
      touched.add(id);
    }
  }

  // Prix affiché : chaque changement entre dans l'historique (le prix courant suit).
  if (input.price && input.price.value > 0) {
    const { op, value } = input.price;
    if (op !== "fixer" && value > 80) return { error: "Pourcentage trop grand (80 % maximum)." };
    let rows: { id: string; code: string; current_price_cents: number | null; floor_price_cents?: number | null }[] | null = null;
    const full = await supabase.from("items").select("id, code, current_price_cents, floor_price_cents").in("id", ids);
    if (full.error) rows = (await supabase.from("items").select("id, code, current_price_cents").in("id", ids)).data;
    else rows = full.data;
    const under: string[] = [];
    const noPrice: string[] = [];
    for (const r of rows ?? []) {
      const change = bulkPrice(r.current_price_cents, op, value, r.floor_price_cents ?? null);
      if (change.skipped === "sous_plancher") under.push(r.code);
      if (change.skipped === "sans_prix") noPrice.push(r.code);
      if (change.next == null) continue;
      const kind = r.current_price_cents == null ? "estimation" : change.next < r.current_price_cents ? "baisse" : "hausse";
      const { error } = await supabase.from("price_history").insert({ item_id: r.id, price_cents: change.next, kind, reason: "modification en lot" });
      if (error) return { error: "Prix non enregistré, réessayez." };
      touched.add(r.id);
    }
    if (under.length) notes.push(`Laissés à leur prix pour ne pas passer sous le plancher : ${under.join(", ")}.`);
    if (noPrice.length) notes.push(`Sans prix, donc pas touchés : ${noPrice.join(", ")}.`);
  }

  if (touched.size) refresh();
  return { changed: touched.size, notes };
}
