"use server";

import { refresh } from "next/cache";
import { createClient, getCurrentAccountId } from "@/lib/supabase/server";
import { lesNumeros } from "@/lib/data/numeros";
import { splitCost } from "@/lib/domain/books";
import { cleNumero, listeNumeros } from "@/lib/domain/numero";
import { parseEurosToCents } from "@/lib/money";

const NOT_READY = "La base doit d’abord être mise à jour : passez le fichier ajout-argent.sql dans Supabase (voir le message de la mise à jour).";

export interface FormState {
  error?: string;
  saved?: boolean;
  info?: string;
}

async function ctx() {
  const supabase = await createClient();
  const accountId = await getCurrentAccountId();
  return supabase && accountId ? { supabase, accountId } : null;
}

export async function saveLot(_prev: FormState, formData: FormData): Promise<FormState> {
  const c = await ctx();
  if (!c) return { error: "Base de données non branchée." };
  const id = String(formData.get("id") ?? "") || null;
  const code = String(formData.get("code") ?? "").trim().toUpperCase();
  const costRaw = String(formData.get("cost") ?? "").trim();
  const cost = costRaw ? parseEurosToCents(costRaw) : null;
  if (!code) return { error: "Donnez un code au lot (ex. PRL1)." };
  if (costRaw && cost == null) return { error: `Montant illisible : « ${costRaw} »` };
  const row = {
    code,
    supplier: String(formData.get("supplier") ?? "").trim() || null,
    bought_at: String(formData.get("bought_at") ?? "") || null,
    total_cost_cents: cost,
    notes: String(formData.get("notes") ?? "").trim() || null,
  };
  const { error } = id ? await c.supabase.from("supplier_lots").update(row).eq("id", id) : await c.supabase.from("supplier_lots").insert({ ...row, account_id: c.accountId });
  if (error) return { error: error.code === "23505" ? `Le code ${code} existe déjà.` : NOT_READY };
  refresh();
  return { saved: true };
}

/** Rattache des articles au lot d'après leurs numéros (« 1.1 à 1.15 »). Un article vendu a rendu le sien : celui en stock l'emporte. */
export async function addItemsToLot(_prev: FormState, formData: FormData): Promise<FormState> {
  const c = await ctx();
  if (!c) return { error: "Base de données non branchée." };
  const lotId = String(formData.get("lot_id") ?? "");
  const numeros = listeNumeros(String(formData.get("numbers") ?? ""));
  if (!numeros.length) return { error: "Tapez des numéros, par exemple « 1.1 à 1.15, 2.3 »." };
  const { articles } = await lesNumeros();
  const par = new Map<string, string>();
  for (const a of [...articles].sort((x, y) => Number(y.vendu) - Number(x.vendu))) {
    par.set(cleNumero(a.code), a.id);
    if (a.numero) par.set(cleNumero(a.numero), a.id);
  }
  const ids = [...new Set(numeros.flatMap((n) => par.get(cleNumero(n)) ?? []))];
  if (!ids.length) return { error: "Aucun article ne porte ces numéros." };
  const { data, error } = await c.supabase.from("items").update({ lot_id: lotId }).in("id", ids).is("deleted_at", null).select("id");
  if (error) return { error: NOT_READY };
  refresh();
  const found = data?.length ?? 0;
  return { saved: true, info: `${found} article(s) rattaché(s)${found < numeros.length ? ` ; ${numeros.length - found} numéro(s) introuvable(s)` : ""}.` };
}

export async function removeItemFromLot(itemId: string): Promise<{ error?: string }> {
  const c = await ctx();
  if (!c) return { error: "Base de données non branchée." };
  const { error } = await c.supabase.from("items").update({ lot_id: null }).eq("id", itemId);
  if (error) return { error: "Non enregistré, réessayez." };
  refresh();
  return {};
}

/** Répartit le coût du lot à parts égales sur ses articles qui n'ont pas de prix d'achat. */
export async function spreadLotCost(lotId: string): Promise<{ error?: string; info?: string }> {
  const c = await ctx();
  if (!c) return { error: "Base de données non branchée." };
  const { data: lot } = await c.supabase.from("supplier_lots").select("total_cost_cents").eq("id", lotId).single();
  if (!lot?.total_cost_cents) return { error: "Saisissez d’abord le prix total du lot." };
  const { data: items } = await c.supabase.from("items").select("id, purchase_price_cents").eq("lot_id", lotId).is("deleted_at", null).order("item_number");
  const all = items ?? [];
  const priced = all.filter((i) => i.purchase_price_cents != null).reduce((s, i) => s + (i.purchase_price_cents ?? 0), 0);
  const todo = all.filter((i) => i.purchase_price_cents == null);
  if (!todo.length) return { info: "Tous les articles du lot ont déjà un prix d’achat." };
  const parts = splitCost(Math.max(0, lot.total_cost_cents - priced), todo.length);
  for (let k = 0; k < todo.length; k++) {
    await c.supabase.from("items").update({ purchase_price_cents: parts[k] }).eq("id", todo[k].id);
  }
  refresh();
  return { info: `${todo.length} article(s) ont reçu un prix d’achat de ${(parts[0] / 100).toFixed(2).replace(".", ",")} € environ.` };
}

export async function deleteLot(lotId: string): Promise<{ error?: string }> {
  const c = await ctx();
  if (!c) return { error: "Base de données non branchée." };
  const { error } = await c.supabase.from("supplier_lots").delete().eq("id", lotId);
  if (error) return { error: "Lot non supprimé, réessayez." };
  refresh();
  return {};
}
