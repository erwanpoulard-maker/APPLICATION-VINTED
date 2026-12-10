"use server";

import { refresh } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { titleWithModel } from "@/lib/sizing/jeans";

/** Enregistre la taille proposée d'après les mesures (le vendeur a cliqué). */
export async function applySize(itemId: string, size: string): Promise<{ error?: string }> {
  const supabase = await createClient();
  if (!supabase) return { error: "Base de données non branchée." };
  const label = size.trim().slice(0, 60);
  if (!label) return { error: "Taille vide." };
  const { error } = await supabase.from("items").update({ size_label: label }).eq("id", itemId);
  if (error) return { error: "Taille non enregistrée, réessayez." };
  refresh();
  return {};
}

/** Le vendeur confirme le modèle (après avoir vu l'étiquette) : il entre dans le titre. */
export async function confirmModel(itemId: string, model: string): Promise<{ error?: string }> {
  const supabase = await createClient();
  if (!supabase) return { error: "Base de données non branchée." };
  if (!/^[0-9A-Za-z' -]{2,20}$/.test(model)) return { error: "Modèle illisible." };
  const { data: item } = await supabase.from("items").select("title, brands(name)").eq("id", itemId).single();
  if (!item?.title) return { error: "Donnez d’abord un titre à l’article." };
  const { error } = await supabase.from("items").update({ title: titleWithModel(item.title, item.brands?.name, model) }).eq("id", itemId);
  if (error) return { error: "Titre non enregistré, réessayez." };
  refresh();
  return {};
}
