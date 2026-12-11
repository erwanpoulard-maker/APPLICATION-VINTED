import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";
import { checkPhotos, type PhotoCheck } from "@/lib/domain/photo-check";

/**
 * Photos à compléter, pour une liste d'articles. Si la base n'a pas encore
 * les colonnes (photos.view, items.photos_complete), on ne juge que le
 * nombre de photos : rien ne casse.
 */
export async function getPhotoChecks(supabase: SupabaseClient<Database>, itemIds: string[]): Promise<Map<string, PhotoCheck>> {
  const out = new Map<string, PhotoCheck>();
  const ids = [...new Set(itemIds)];
  if (ids.length === 0) return out;

  const views = new Map<string, (string | null)[]>();
  const items = new Map<string, { size: string | null; key: string | null; complete: boolean }>();
  const defects = new Map<string, number>();

  for (let i = 0; i < ids.length; i += 150) {
    const chunk = ids.slice(i, i + 150);
    const [photos, rows, defs] = await Promise.all([
      selectPhotos(supabase, chunk),
      selectItems(supabase, chunk),
      supabase.from("item_defects").select("item_id").in("item_id", chunk),
    ]);
    for (const p of photos) {
      if (!p.item_id) continue;
      const list = views.get(p.item_id) ?? [];
      list.push(p.view);
      views.set(p.item_id, list);
    }
    for (const r of rows) items.set(r.id, { size: r.size_label, key: r.key, complete: r.complete });
    for (const d of defs.data ?? []) defects.set(d.item_id, (defects.get(d.item_id) ?? 0) + 1);
  }

  for (const id of ids) {
    const item = items.get(id);
    out.set(
      id,
      checkPhotos({
        views: views.get(id) ?? [],
        defects: defects.get(id) ?? 0,
        sizeLabel: item?.size ?? null,
        categoryKey: item?.key ?? null,
        complete: item?.complete ?? false,
      }),
    );
  }
  return out;
}

async function selectPhotos(supabase: SupabaseClient<Database>, ids: string[]): Promise<{ item_id: string | null; view: string | null }[]> {
  const withView = await supabase.from("photos").select("item_id, view").in("item_id", ids).neq("state", "corbeille").limit(5000);
  if (!withView.error) return withView.data ?? [];
  const { data } = await supabase.from("photos").select("item_id").in("item_id", ids).neq("state", "corbeille").limit(5000);
  return (data ?? []).map((p) => ({ item_id: p.item_id, view: null }));
}

async function selectItems(supabase: SupabaseClient<Database>, ids: string[]) {
  const full = await supabase.from("items").select("id, size_label, photos_complete, categories(key)").in("id", ids);
  if (!full.error) return (full.data ?? []).map((r) => ({ id: r.id, size_label: r.size_label, key: r.categories?.key ?? null, complete: r.photos_complete }));
  const { data } = await supabase.from("items").select("id, size_label, categories(key)").in("id", ids);
  return (data ?? []).map((r) => ({ id: r.id, size_label: r.size_label, key: r.categories?.key ?? null, complete: false }));
}
