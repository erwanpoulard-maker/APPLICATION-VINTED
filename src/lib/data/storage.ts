import "server-only";

import { createClient } from "@/lib/supabase/server";
import { parseItemSearch } from "@/lib/domain/item-search";
import type { ItemStatus } from "@/lib/domain/status";
import { signPhotoPaths } from "./queries";

/** Articles physiquement chez soi, pas encore vendus. */
export const IN_STOCK: ItemStatus[] = ["brouillon", "photos_a_valider", "pret", "publie", "reserve", "en_pause"];

export type StorageView = "a_ranger" | "stock" | "a_expedier";

export interface StorageRow {
  id: string;
  code: string;
  itemNumber: number;
  title: string | null;
  brand: string | null;
  size: string | null;
  status: ItemStatus;
  location: string | null;
  thumbUrl: string | null;
}

/**
 * Liste de la page « Rangement ». Avec une recherche, on cherche dans tous les
 * articles (même vendus) ; sinon on montre la vue choisie.
 */
export async function listItemsForStorage(view: StorageView, search?: string): Promise<StorageRow[] | null> {
  const supabase = await createClient();
  if (!supabase) return null;

  let query = supabase
    .from("items")
    .select("id, code, item_number, title, size_label, status, storage_location, brands(name), main_photo:photos!items_main_photo_fk(thumb_path)")
    .is("deleted_at", null)
    .order("item_number")
    .limit(400);

  const q = parseItemSearch(search);
  if (q.kind === "number") {
    // « 3 » peut aussi être le nom d'un bac : on cherche les deux.
    query = query.or(`item_number.eq.${q.number},storage_location.ilike."${q.raw.replace(/["\\,()*%]/g, "")}"`);
  } else if (q.kind === "text") {
    const like = `"*${q.text}*"`;
    query = query.or(`storage_location.ilike.${like},title.ilike.${like},code.ilike.${like},size_label.ilike.${like}`);
  } else if (view === "a_expedier") {
    query = query.eq("status", "vendu");
  } else {
    query = query.in("status", IN_STOCK);
    if (view === "a_ranger") query = query.is("storage_location", null);
  }

  const { data, error } = await query;
  if (error) throw error;
  const signed = await signPhotoPaths(supabase, (data ?? []).map((r) => r.main_photo?.thumb_path ?? null));
  return (data ?? []).map((r) => ({
    id: r.id,
    code: r.code,
    itemNumber: r.item_number,
    title: r.title,
    brand: r.brands?.name ?? null,
    size: r.size_label,
    status: r.status as ItemStatus,
    location: r.storage_location,
    thumbUrl: r.main_photo?.thumb_path ? (signed.get(r.main_photo.thumb_path) ?? null) : null,
  }));
}

/** Emplacements déjà utilisés, pour les proposer à la saisie. */
export async function listKnownLocations(): Promise<string[]> {
  const supabase = await createClient();
  if (!supabase) return [];
  const { data } = await supabase.from("items").select("storage_location").not("storage_location", "is", null).is("deleted_at", null).limit(2000);
  const set = new Set((data ?? []).map((r) => r.storage_location!).filter(Boolean));
  return [...set].sort((a, b) => a.localeCompare(b, "fr", { numeric: true }));
}

export interface LabelItem {
  code: string;
  title: string | null;
  brand: string | null;
  size: string | null;
}

/** Articles à étiqueter : par liste de codes, ou par plage de numéros. */
export async function listItemsForLabels(sel: { codes?: string[]; from?: number; to?: number }): Promise<LabelItem[] | null> {
  const supabase = await createClient();
  if (!supabase) return null;
  let query = supabase.from("items").select("code, title, size_label, brands(name)").is("deleted_at", null).order("item_number").limit(500);
  if (sel.codes?.length) query = query.in("code", sel.codes.slice(0, 500));
  else if (sel.from != null && sel.to != null) query = query.gte("item_number", Math.min(sel.from, sel.to)).lte("item_number", Math.max(sel.from, sel.to));
  else return [];
  const { data, error } = await query;
  if (error) throw error;
  return (data ?? []).map((r) => ({ code: r.code, title: r.title, brand: r.brands?.name ?? null, size: r.size_label }));
}

/** Plus grand numéro d'article attribué (pour proposer « les derniers articles »). */
export async function getLastItemNumber(): Promise<number | null> {
  const supabase = await createClient();
  if (!supabase) return null;
  const { data } = await supabase.from("items").select("item_number").is("deleted_at", null).order("item_number", { ascending: false }).limit(1).maybeSingle();
  return data?.item_number ?? 0;
}
