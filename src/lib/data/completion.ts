import "server-only";

import { DEFAULT_CONDITION } from "@/lib/domain/completion";
import { createClient } from "@/lib/supabase/server";
import { completionGaps, type CompletionItem, type Gaps } from "@/lib/domain/completion";
import { resolveCategory } from "@/lib/catalog/vinted";
import type { ItemStatus } from "@/lib/domain/status";
import { lesNumeros } from "./numeros";
import { signPhotoPaths } from "./queries";

/** Articles en stock (pas vendus, pas à la corbeille). */
const STOCK: ItemStatus[] = ["brouillon", "photos_a_valider", "pret", "publie", "reserve", "en_pause"];

export interface CompletionRow {
  id: string;
  code: string;
  numero: string | null;
  title: string | null;
  status: ItemStatus;
  category: string | null;
  thumbUrl: string | null;
  item: CompletionItem;
  gaps: Gaps;
}

/** Tous les articles en stock, avec ce qui manque à chacun. Null si la base n'est pas branchée. */
export async function listItemsToComplete(): Promise<CompletionRow[] | null> {
  const supabase = await createClient();
  if (!supabase) return null;
  const { data, error } = await supabase
    .from("items")
    .select(
      "id, code, title, status, size_label, color, material, presentation, description, condition, current_price_cents, brands(name), categories(key, name), main_photo:photos!items_main_photo_fk(thumb_path), item_measurements(value_cm)",
    )
    .is("deleted_at", null)
    .in("status", STOCK)
    .order("item_number")
    .limit(500);
  if (error) throw error;
  const ids = (data ?? []).map((r) => r.id);
  const photoCount = new Map<string, number>();
  for (let i = 0; i < ids.length; i += 150) {
    const { data: photos } = await supabase.from("photos").select("item_id").in("item_id", ids.slice(i, i + 150)).neq("state", "corbeille");
    for (const p of photos ?? []) if (p.item_id) photoCount.set(p.item_id, (photoCount.get(p.item_id) ?? 0) + 1);
  }
  const [signed, numeros] = await Promise.all([signPhotoPaths(supabase, (data ?? []).map((r) => r.main_photo?.thumb_path ?? null)), lesNumeros()]);
  return (data ?? []).map((r) => {
    const item: CompletionItem = {
      title: r.title,
      categoryKey: r.categories?.key ?? null,
      brand: r.brands?.name ?? null,
      color: r.color,
      material: r.material,
      size: r.size_label,
      presentation: r.presentation,
      description: r.description,
      condition: r.condition ?? DEFAULT_CONDITION,
      priceCents: r.current_price_cents,
      measureCount: r.item_measurements?.length ?? 0,
      photoCount: photoCount.get(r.id) ?? 0,
    };
    return {
      id: r.id,
      code: r.code,
      numero: numeros.par.get(r.id) ?? null,
      title: r.title,
      status: r.status,
      category: resolveCategory(r.categories?.key)?.path ?? r.categories?.name ?? null,
      thumbUrl: r.main_photo?.thumb_path ? (signed.get(r.main_photo.thumb_path) ?? null) : null,
      item,
      gaps: completionGaps(item),
    };
  });
}
