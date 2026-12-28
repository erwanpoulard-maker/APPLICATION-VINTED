"use server";

import { redirect } from "next/navigation";
import { designer } from "@/lib/domain/numero";
import { createClient, getCurrentAccountId } from "@/lib/supabase/server";

/**
 * Crée une nouvelle fiche à partir d'une autre, pour un deuxième exemplaire
 * bien réel du même article. Les photos ne sont pas copiées : on photographie
 * le nouvel exemplaire. Rien n'est publié sur Vinted.
 */
export async function duplicateItem(itemId: string): Promise<{ error?: string }> {
  const supabase = await createClient();
  const accountId = await getCurrentAccountId();
  if (!supabase || !accountId) return { error: "Base de données non branchée." };
  const { data: src, error } = await supabase.from("items").select("*").eq("id", itemId).single();
  if (error || !src) return { error: "Article introuvable." };
  const copy: Record<string, unknown> = {
    account_id: accountId,
    status: "brouillon",
    title: src.title,
    description: src.description,
    brand_id: src.brand_id,
    category_id: src.category_id,
    size_label: src.size_label,
    color: src.color,
    material: src.material,
    condition: src.condition,
    purchase_price_cents: src.purchase_price_cents,
    purchase_date: src.purchase_date,
    purchase_source: src.purchase_source,
    // Son numéro n'est pas copié : c'est un autre vêtement, il aura le sien.
    notes: [`Copie de ${designer({ numero: src.numero, titre: src.title })}.`, src.notes].filter(Boolean).join(" "),
  };
  for (const k of ["presentation", "target_price_cents", "floor_price_cents", "listing_template_id", "lot_id"] as const) {
    if (k in src) copy[k] = (src as Record<string, unknown>)[k];
  }
  const { data: created, error: insErr } = await supabase.from("items").insert(copy as never).select("id, code").single();
  if (insErr || !created) return { error: "La copie n’a pas pu être créée. Réessayez." };
  if (src.current_price_cents != null) await supabase.from("price_history").insert({ item_id: created.id, price_cents: src.current_price_cents, kind: "estimation" });
  // Mesures : souvent identiques pour deux exemplaires du même modèle ; modifiables ensuite.
  const { data: measures } = await supabase.from("item_measurements").select("measure_definition_id, value_cm").eq("item_id", itemId);
  if (measures?.length) await supabase.from("item_measurements").insert(measures.map((m) => ({ ...m, item_id: created.id })));
  redirect(`/articles/${created.code}/modifier`);
}
