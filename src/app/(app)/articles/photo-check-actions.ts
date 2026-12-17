"use server";

import { createClient } from "@/lib/supabase/server";

/**
 * « C'est bon comme ça » : l'article n'est plus signalé « photos à
 * compléter » et redevient prêt à publier. Réversible depuis sa fiche.
 */
export async function setPhotosComplete(itemId: string, complete: boolean): Promise<{ error?: string }> {
  const supabase = await createClient();
  if (!supabase) return { error: "Base de données non branchée." };
  const { error } = await supabase.from("items").update({ photos_complete: complete }).eq("id", itemId);
  if (error) {
    const missing = error.code === "PGRST204" || error.code === "42703" || /column/i.test(error.message ?? "");
    return { error: missing ? "La base n’est pas encore à jour pour ce bouton (ajout-photos-a-completer.sql)." : "Non enregistré, réessayez." };
  }
  return {};
}

/** « Tout marquer prêt » : les photos de tous ces articles sont validées d'un coup. */
export async function setPhotosCompleteMany(itemIds: string[]): Promise<{ error?: string; count?: number }> {
  const supabase = await createClient();
  if (!supabase) return { error: "Base de données non branchée." };
  const ids = [...new Set(itemIds)].filter((id) => /^[0-9a-f-]{36}$/i.test(id)).slice(0, 500);
  if (!ids.length) return { count: 0 };
  const { error } = await supabase.from("items").update({ photos_complete: true }).in("id", ids);
  if (error) return { error: "Non enregistré, réessayez." };
  return { count: ids.length };
}
