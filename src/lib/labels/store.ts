"use client";

import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";

/**
 * Range un bordereau dans Vendia, avec son article : seau privé « bordereaux »,
 * chemin <compte>/<article>.pdf (un bordereau par article, le dernier remplace l'ancien).
 */
export async function storeLabel(supabase: SupabaseClient<Database>, itemId: string, bytes: ArrayBuffer): Promise<"ok" | "pas-active" | "erreur"> {
  const { data: member } = await supabase.from("account_members").select("account_id").limit(1).maybeSingle();
  if (!member?.account_id) return "erreur";
  const path = `${member.account_id}/${itemId}.pdf`;
  const up = await supabase.storage.from("bordereaux").upload(path, new Blob([bytes], { type: "application/pdf" }), { upsert: true, contentType: "application/pdf" });
  if (up.error) return /bucket|not found/i.test(up.error.message) ? "pas-active" : "erreur";
  const { error } = await supabase.from("items").update({ label_path: path, label_saved_at: new Date().toISOString() }).eq("id", itemId);
  if (error) return /label_path|column/i.test(error.message) ? "pas-active" : "erreur";
  return "ok";
}
