"use server";

import { createClient, getCurrentAccountId } from "@/lib/supabase/server";

const NOT_READY = "La base doit d’abord recevoir le fichier ajout-produit-vers-annonce.sql.";

export async function loadBackgroundPrompt(): Promise<{ prompt: string; error?: string }> {
  const supabase = await createClient();
  const accountId = await getCurrentAccountId();
  if (!supabase || !accountId) return { prompt: "", error: "Base de données non branchée." };
  const { data, error } = await supabase.from("account_settings").select("background_prompt").eq("account_id", accountId).maybeSingle();
  return error ? { prompt: "", error: NOT_READY } : { prompt: data?.background_prompt ?? "" };
}

/** Enregistré tel qu'il est écrit : aucune correction, aucun ajout. */
export async function saveBackgroundPrompt(prompt: string): Promise<{ error?: string }> {
  if (typeof prompt !== "string" || !prompt.trim()) return { error: "Écrivez votre prompt." };
  if (prompt.length > 8000) return { error: "Prompt trop long (8 000 caractères au plus)." };
  const supabase = await createClient();
  const accountId = await getCurrentAccountId();
  if (!supabase || !accountId) return { error: "Base de données non branchée." };
  const { error } = await supabase.from("account_settings").update({ background_prompt: prompt }).eq("account_id", accountId);
  return error ? { error: NOT_READY } : {};
}
