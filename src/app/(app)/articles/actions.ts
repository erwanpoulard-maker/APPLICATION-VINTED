"use server";

import { redirect } from "next/navigation";
import { createClient, getCurrentAccountId } from "@/lib/supabase/server";
import { parseEurosToCents } from "@/lib/money";
import { CONDITION_LABELS, type ItemCondition } from "@/lib/domain/status";

export interface FormState {
  error?: string;
}

/**
 * Crée un article. Le numéro (A-0001…) est attribué par la base, jamais par
 * le navigateur : deux onglets ouverts ne peuvent pas obtenir le même.
 */
export async function createItem(_prev: FormState, formData: FormData): Promise<FormState> {
  const supabase = await createClient();
  const accountId = await getCurrentAccountId();
  if (!supabase || !accountId) return { error: "La base de données n’est pas encore branchée." };

  const text = (key: string) => {
    const v = formData.get(key);
    return typeof v === "string" && v.trim() !== "" ? v.trim() : null;
  };

  const title = text("title");
  if (!title) return { error: "Donnez au moins un titre court, par exemple « Sweat gris Nike »." };

  const priceRaw = text("price");
  const price = priceRaw ? parseEurosToCents(priceRaw) : null;
  if (priceRaw && price == null) return { error: `Prix illisible : « ${priceRaw} »` };
  const purchaseRaw = text("purchase_price");
  const purchase = purchaseRaw ? parseEurosToCents(purchaseRaw) : null;
  if (purchaseRaw && purchase == null) return { error: `Prix d’achat illisible : « ${purchaseRaw} »` };

  const conditionRaw = text("condition");
  const condition = conditionRaw && conditionRaw in CONDITION_LABELS ? (conditionRaw as ItemCondition) : null;

  // Marque : retrouvée ou créée (la base la normalise : « NIKE » = « Nike »).
  let brandId: string | null = null;
  const brandName = text("brand");
  if (brandName) {
    const { data: brand, error } = await supabase
      .from("brands")
      .upsert({ account_id: accountId, name: brandName, normalized: brandName.toLowerCase() }, { onConflict: "account_id,normalized" })
      .select("id")
      .single();
    if (error) return { error: "Impossible d’enregistrer la marque." };
    brandId = brand.id;
  }

  const { data: item, error } = await supabase
    .from("items")
    .insert({
      account_id: accountId,
      title,
      brand_id: brandId,
      category_id: text("category_id"),
      size_label: text("size"),
      color: text("color"),
      condition,
      storage_location: text("storage_location"),
      purchase_price_cents: purchase,
      notes: text("notes"),
    })
    .select("id, code")
    .single();
  if (error || !item) return { error: "L’article n’a pas pu être créé. Réessayez." };

  if (purchase != null) {
    await supabase.from("price_history").insert({ item_id: item.id, price_cents: purchase, kind: "achat" });
  }
  if (price != null) {
    await supabase.from("price_history").insert({ item_id: item.id, price_cents: price, kind: "estimation" });
  }

  redirect(`/articles/${item.code}`);
}
