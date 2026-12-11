import "server-only";

import { createClient } from "@/lib/supabase/server";
import { parseItemSearch } from "@/lib/domain/item-search";
import type { ItemStatus } from "@/lib/domain/status";
import { STOCK_VIEWS, type StockView } from "@/lib/domain/stages";
import { signPhotoPaths } from "./queries";
import { getReadiness, readyStatus } from "./readiness";

/** Articles physiquement chez soi, pas encore vendus. */
const PRE_SALE = STOCK_VIEWS.find((v) => v.id === "creation")!.statuses as ItemStatus[];

export const IN_STOCK: ItemStatus[] = ["brouillon", "photos_a_valider", "pret", "publie", "reserve", "en_pause"];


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
  priceCents: number | null;
  /** En création : ce qui manque à la fiche pour publier (hors photos). */
  missing: string[];
  /** « Il manque le dos… » si des photos sont à compléter (articles pas encore en vente). */
  photoNote: string | null;
}

/**
 * Liste de la page « Stock ». Avec une recherche, on cherche dans tous les
 * articles (même vendus) ; sinon on montre la partie choisie, éventuellement
 * limitée aux articles sans emplacement.
 */
export async function listItemsForStorage(view: StockView, search?: string, onlyUnplaced = false): Promise<StorageRow[] | null> {
  const supabase = await createClient();
  if (!supabase) return null;

  let query = supabase
    .from("items")
    .select("id, code, item_number, title, size_label, status, storage_location, current_price_cents, brands(name), main_photo:photos!items_main_photo_fk(thumb_path)")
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
  } else {
    const statuses = STOCK_VIEWS.find((v) => v.id === view)?.statuses;
    query = statuses ? query.in("status", statuses) : query.neq("status", "retire");
    if (onlyUnplaced) query = query.is("storage_location", null);
  }

  const { data, error } = await query;
  if (error) throw error;
  // Le signalement ne sert qu'avant la mise en vente.
  const toCheck = (data ?? []).filter((r) => PRE_SALE.includes(r.status as ItemStatus)).map((r) => r.id);
  const [signed, readiness] = await Promise.all([
    signPhotoPaths(supabase, (data ?? []).map((r) => r.main_photo?.thumb_path ?? null)),
    getReadiness(supabase, toCheck),
  ]);
  return (data ?? []).map((r) => ({
    id: r.id,
    code: r.code,
    itemNumber: r.item_number,
    title: r.title,
    brand: r.brands?.name ?? null,
    size: r.size_label,
    status: readyStatus(r.status as ItemStatus, readiness.get(r.id)),
    missing: (readiness.get(r.id)?.missing ?? []).filter((m) => m !== "photos à compléter"),
    location: r.storage_location,
    priceCents: r.current_price_cents,
    thumbUrl: r.main_photo?.thumb_path ? (signed.get(r.main_photo.thumb_path) ?? null) : null,
    photoNote: readiness.get(r.id)?.photoNote ?? null,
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

/** Nombre d'articles dans chaque partie du stock (pour les onglets). */
export async function countStockViews(): Promise<Record<StockView, number> & { sansEmplacement: number }> {
  const counts = { tout: 0, creation: 0, vente: 0, a_expedier: 0, sansEmplacement: 0 };
  const supabase = await createClient();
  if (!supabase) return counts;
  const { data } = await supabase.from("items").select("status, storage_location").is("deleted_at", null).neq("status", "retire").limit(5000);
  for (const r of data ?? []) {
    counts.tout++;
    const v = STOCK_VIEWS.find((x) => x.statuses?.includes(r.status as ItemStatus));
    if (v) counts[v.id]++;
    if (!r.storage_location && IN_STOCK.includes(r.status as ItemStatus)) counts.sansEmplacement++;
  }
  return counts;
}
