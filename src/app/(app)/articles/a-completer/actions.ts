"use server";

import { refresh } from "next/cache";
import { createClient, getCurrentAccountId } from "@/lib/supabase/server";
import { ensureCategory } from "@/lib/catalog/ensure";
import { resolveCategory } from "@/lib/catalog/vinted";
import { AI_FIELDS, DEFAULT_CONDITION, type ProposalField } from "@/lib/domain/completion";

/**
 * Enregistre les propositions de l'IA que le vendeur a gardées pour un article.
 * Seuls les champs que l'IA a le droit de remplir passent, plus son état par
 * défaut (« Très bon état ») ; prix, bac et mesures ne sont jamais touchés ici.
 */
export async function applyCompletion(itemId: string, values: Partial<Record<ProposalField, string>>): Promise<{ error?: string; saved?: number }> {
  const supabase = await createClient();
  const accountId = await getCurrentAccountId();
  if (!supabase || !accountId) return { error: "Base de données non branchée." };

  const v = (k: ProposalField) => {
    const raw = values[k];
    return typeof raw === "string" && raw.trim() ? raw.replace(/\r\n?/g, "\n").trim().slice(0, 2000) : null;
  };
  const keys = (Object.keys(values) as ProposalField[]).filter((k) => ((AI_FIELDS as readonly string[]).includes(k) || k === "état") && v(k));
  if (!keys.length) return { error: "Rien de coché pour cet article." };

  const update: {
    title?: string;
    category_id?: string;
    brand_id?: string;
    color?: string;
    material?: string;
    size_label?: string;
    presentation?: string;
    condition?: typeof DEFAULT_CONDITION;
  } = {};
  // État : seulement son « Très bon état » par défaut, jamais une autre valeur venue d'ailleurs.
  if (v("état") === DEFAULT_CONDITION) update.condition = DEFAULT_CONDITION;
  if (v("titre")) update.title = v("titre")!.slice(0, 120);
  if (v("couleur")) update.color = v("couleur")!;
  if (v("matière")) update.material = v("matière")!;
  if (v("taille")) update.size_label = v("taille")!;
  if (v("présentation")) update.presentation = v("présentation")!;
  if (v("catégorie")) {
    if (!resolveCategory(v("catégorie"))) return { error: "Catégorie inconnue." };
    const id = await ensureCategory(supabase, accountId, v("catégorie")!);
    if (!id) return { error: "Catégorie non enregistrée, réessayez." };
    update.category_id = id;
  }
  if (v("marque")) {
    const name = v("marque")!.slice(0, 80);
    const { data: brand, error } = await supabase
      .from("brands")
      .upsert({ account_id: accountId, name, normalized: name.toLowerCase() }, { onConflict: "account_id,normalized" })
      .select("id")
      .single();
    if (error || !brand) return { error: "Impossible d’enregistrer la marque." };
    update.brand_id = brand.id;
  }

  const { error } = await supabase.from("items").update(update).eq("id", itemId).is("deleted_at", null);
  if (error) return { error: "Les changements n’ont pas pu être enregistrés. Réessayez." };
  // Fiche validée par lui : pas de « c'est bon comme ça » à redonner pour les photos.
  await supabase.from("items").update({ photos_complete: true }).eq("id", itemId);
  refresh();
  return { saved: keys.length };
}
