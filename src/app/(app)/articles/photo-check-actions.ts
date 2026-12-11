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
