"use server";

import { createClient } from "@/lib/supabase/server";
import { normalizeLocation } from "@/lib/domain/item-search";

/** Range un ou plusieurs articles au même endroit. Vide = retire l'emplacement. */
export async function saveLocation(itemIds: string[], raw: string): Promise<{ error?: string; location?: string | null }> {
  const supabase = await createClient();
  if (!supabase) return { error: "Base de données non branchée." };
  const ids = [...new Set(itemIds)].slice(0, 500);
  if (ids.length === 0) return {};
  const location = normalizeLocation(raw);
  const { error } = await supabase.from("items").update({ storage_location: location }).in("id", ids);
  if (error) return { error: "Emplacement non enregistré, réessayez." };
  return { location };
}
