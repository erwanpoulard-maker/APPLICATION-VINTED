"use server";

import { refresh } from "next/cache";
import { createClient, getCurrentAccountId } from "@/lib/supabase/server";

export interface TemplateFormState {
  error?: string;
  saved?: boolean;
}

/** Enregistre les modèles de titre et de description du compte (toutes catégories). */
export async function saveTemplates(_prev: TemplateFormState, formData: FormData): Promise<TemplateFormState> {
  const supabase = await createClient();
  const accountId = await getCurrentAccountId();
  if (!supabase || !accountId) return { error: "La base de données n’est pas encore branchée." };

  for (const kind of ["titre", "description"] as const) {
    const value = formData.get(kind);
    if (typeof value !== "string" || value.trim() === "") return { error: `Le modèle de ${kind} ne peut pas être vide.` };
    const template = value.replace(/\r\n/g, "\n").trim();
    const { data: existing } = await supabase.from("text_templates").select("id").eq("kind", kind).is("category_id", null).limit(1).maybeSingle();
    const { error } = existing
      ? await supabase.from("text_templates").update({ template }).eq("id", existing.id)
      : await supabase.from("text_templates").insert({ account_id: accountId, kind, template, priority: 0 });
    if (error) return { error: "Modèle non enregistré, réessayez." };
  }
  refresh();
  return { saved: true };
}
