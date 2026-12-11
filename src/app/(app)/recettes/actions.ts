"use server";

import { refresh } from "next/cache";
import { createClient } from "@/lib/supabase/server";

/** Nom de l'acheteur et mode de règlement d'une vente (livre des recettes). */
export async function saveSaleBuyer(code: string, buyer: string, payment: string): Promise<{ error?: string }> {
  const supabase = await createClient();
  if (!supabase) return { error: "Base de données non branchée." };
  const { data: item } = await supabase.from("items").select("id").eq("code", code).maybeSingle();
  if (!item) return { error: "Article introuvable." };
  const { error } = await supabase
    .from("sales")
    .update({ buyer_name: buyer.trim() || null, payment_method: payment.trim() || "Vinted" })
    .eq("item_id", item.id);
  if (error) return { error: "La base doit d’abord être mise à jour (ajout-argent.sql)." };
  refresh();
  return {};
}
