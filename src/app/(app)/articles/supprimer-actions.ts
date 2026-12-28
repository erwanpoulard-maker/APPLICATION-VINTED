"use server";

import { refresh } from "next/cache";
import { createClient } from "@/lib/supabase/server";

export interface Retrait {
  error?: string;
  /** Les articles vraiment supprimés (ou repris). */
  ids?: string[];
}

const PAS_BRANCHEE = { error: "Base de données non branchée." };

/**
 * Retire des articles de Vendia. Rien n'est effacé : ils attendent dans « Articles
 * supprimés » avec leurs photos, et reviennent en un clic. Vinted n'est pas touché.
 */
export async function supprimerArticles(ids: string[]): Promise<Retrait> {
  const supabase = await createClient();
  if (!supabase) return PAS_BRANCHEE;
  const { data, error } = await supabase
    .from("items")
    .update({ deleted_at: new Date().toISOString() })
    .in("id", ids.slice(0, 500))
    .is("deleted_at", null)
    // Un article vendu compte dans le livre des recettes : il reste.
    .not("status", "in", "(vendu,expedie,termine)")
    .select("id");
  if (error) return { error: "Rien n’a été supprimé, réessayez." };
  if (!data.length) return { error: "Un article vendu reste dans vos recettes, il ne se supprime pas." };
  refresh();
  return { ids: data.map((r) => r.id) };
}

/** Remet des articles supprimés à leur place, tels qu'ils étaient. */
export async function reprendreArticles(ids: string[]): Promise<Retrait> {
  const supabase = await createClient();
  if (!supabase) return PAS_BRANCHEE;
  const { data, error } = await supabase.from("items").update({ deleted_at: null }).in("id", ids.slice(0, 500)).select("id");
  if (error || !data.length) return { error: "L’article n’a pas été repris, réessayez." };
  refresh();
  return { ids: data.map((r) => r.id) };
}
