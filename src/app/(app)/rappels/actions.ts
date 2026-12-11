"use server";

import { refresh } from "next/cache";
import { createClient } from "@/lib/supabase/server";

/**
 * Rappel « réexaminer le prix » : « C'est fait » le ferme (le suivant repart
 * de ce jour), « Dans une semaine » le repousse de 7 jours.
 * Avant, aucun bouton ne le fermait : il restait « en retard » pour toujours.
 */
export async function reminderAct(id: string, act: "fait" | "semaine"): Promise<{ error?: string }> {
  const supabase = await createClient();
  if (!supabase) return { error: "Base de données non branchée." };
  const now = Date.now();
  const { error } =
    act === "fait"
      ? await supabase.from("reminders").update({ status: "fait", completed_at: new Date(now).toISOString() }).eq("id", id)
      : await supabase.from("reminders").update({ due_at: new Date(now + 7 * 86_400_000).toISOString() }).eq("id", id);
  if (error) return { error: "Rappel non enregistré, réessayez." };
  refresh();
  return {};
}
