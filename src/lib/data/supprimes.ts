import "server-only";

import { signPhotoPaths } from "@/lib/data/queries";
import { createClient } from "@/lib/supabase/server";

export interface ArticleSupprime {
  id: string;
  titre: string;
  quand: string;
  mini: string | null;
}

/** Les articles supprimés, du dernier au premier. Null si la base n'est pas branchée. */
export async function listSupprimes(): Promise<ArticleSupprime[] | null> {
  const supabase = await createClient();
  if (!supabase) return null;
  const { data, error } = await supabase
    .from("items")
    .select("id, title, deleted_at, main_photo:photos!items_main_photo_fk(thumb_path)")
    .not("deleted_at", "is", null)
    .order("deleted_at", { ascending: false })
    .order("item_number")
    .limit(300);
  if (error) throw error;
  const liens = await signPhotoPaths(supabase, data.map((r) => r.main_photo?.thumb_path ?? null));
  return data.map((r) => ({
    id: r.id,
    titre: r.title?.trim() || "Sans titre",
    quand: r.deleted_at!,
    mini: r.main_photo?.thumb_path ? (liens.get(r.main_photo.thumb_path) ?? null) : null,
  }));
}
