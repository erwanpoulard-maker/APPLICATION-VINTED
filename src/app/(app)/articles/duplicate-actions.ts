"use server";

import { redirect } from "next/navigation";
import { reprendre } from "@/lib/domain/copie";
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
  const copy = {
    ...reprendre(src),
    account_id: accountId,
    status: "brouillon" as const,
    condition: src.condition,
    purchase_price_cents: src.purchase_price_cents,
    purchase_date: src.purchase_date,
    purchase_source: src.purchase_source,
    // Son numéro n'est pas copié : c'est un autre vêtement, il aura le sien.
    notes: [`Copie de ${designer({ numero: src.numero, titre: src.title })}.`, src.notes].filter(Boolean).join(" "),
    ...("lot_id" in src ? { lot_id: src.lot_id } : {}),
  };
  const { data: created, error: insErr } = await supabase.from("items").insert(copy).select("id, code").single();
  if (insErr || !created) return { error: "La copie n’a pas pu être créée. Réessayez." };
  if (src.current_price_cents != null) await supabase.from("price_history").insert({ item_id: created.id, price_cents: src.current_price_cents, kind: "estimation" });
  // Mesures : souvent identiques pour deux exemplaires du même modèle ; modifiables ensuite.
  const { data: measures } = await supabase.from("item_measurements").select("measure_definition_id, value_cm").eq("item_id", itemId);
  if (measures?.length) await supabase.from("item_measurements").insert(measures.map((m) => ({ ...m, item_id: created.id })));
  redirect(`/articles/${created.code}/modifier`);
}
