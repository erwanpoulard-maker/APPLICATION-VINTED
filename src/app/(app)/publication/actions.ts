"use server";

import { refresh } from "next/cache";
import { createClient, getCurrentAccountId } from "@/lib/supabase/server";
import { lifecycleKey, parseLifecycleRules } from "@/lib/domain/lifecycle";
import { normalizePublishSettings } from "@/lib/domain/publish-plan";
import { resolveCategory } from "@/lib/catalog/vinted";

/**
 * Actions de la publication. Aucune ne touche à Vinted : elles notent dans
 * l'application ce que l'utilisateur a fait lui-même sur Vinted.
 */

const NOT_READY = "La base doit d’abord être mise à jour : passez le fichier ajout-publication.sql dans Supabase (voir le message de la mise à jour).";

export interface FormState {
  error?: string;
  saved?: boolean;
}

export async function savePublishSettings(_prev: FormState, formData: FormData): Promise<FormState> {
  const supabase = await createClient();
  const accountId = await getCurrentAccountId();
  if (!supabase || !accountId) return { error: "Base de données non branchée." };
  const perDay = Number(formData.get("per_day"));
  const time = String(formData.get("time") ?? "");
  const days = formData.getAll("days").map(Number);
  if (!Number.isInteger(perDay) || perDay < 1 || perDay > 50) return { error: "Entre 1 et 50 annonces par jour." };
  if (!/^[0-2]\d:[0-5]\d$/.test(time)) return { error: "Heure illisible (ex. 17:00)." };
  if (days.length === 0) return { error: "Choisissez au moins un jour." };
  const s = normalizePublishSettings({ publish_per_day: perDay, publish_time: time, publish_days: days });
  const { error } = await supabase
    .from("account_settings")
    .update({ publish_per_day: s.perDay, publish_time: s.time, publish_days: s.days })
    .eq("account_id", accountId);
  if (error) return { error: NOT_READY };
  refresh();
  return { saved: true };
}

export async function saveLifecycleRules(_prev: FormState, formData: FormData): Promise<FormState> {
  const supabase = await createClient();
  const accountId = await getCurrentAccountId();
  if (!supabase || !accountId) return { error: "Base de données non branchée." };
  const raw = [0, 1, 2, 3].map((i) => ({
    day: Number(formData.get(`day_${i}`)),
    action: String(formData.get(`action_${i}`) ?? ""),
    percent: Number(String(formData.get(`percent_${i}`) ?? "").replace(",", ".")),
  }));
  const rules = parseLifecycleRules(raw.filter((r) => r.action !== "" && r.day > 0));
  const { error } = await supabase.from("account_settings").update({ lifecycle_rules: JSON.parse(JSON.stringify(rules)) }).eq("account_id", accountId);
  if (error) return { error: NOT_READY };
  refresh();
  return { saved: true };
}

/**
 * Réponse à une étape du cycle de vie :
 * - « baisse » : il a changé le prix sur Vinted, on note le nouveau prix ;
 * - « republier » : il a supprimé puis remis l'annonce, la mise en ligne repart de zéro ;
 * - « ignorer » : l'étape disparaît ;
 * - « reporter » : elle revient dans 3 jours.
 */
export async function lifecycleAct(input: {
  itemId: string;
  listingId: string;
  day: number;
  act: "baisse" | "republier" | "ignorer" | "reporter";
  priceCents?: number | null;
}): Promise<{ error?: string }> {
  const supabase = await createClient();
  const accountId = await getCurrentAccountId();
  if (!supabase || !accountId) return { error: "Base de données non branchée." };
  const now = new Date();

  if (input.act === "baisse") {
    if (!input.priceCents || input.priceCents <= 0) return { error: "Prix illisible." };
    const { error } = await supabase
      .from("price_history")
      .insert({ item_id: input.itemId, price_cents: Math.round(input.priceCents), kind: "baisse", reason: `Cycle de vie, J+${input.day}` });
    if (error) return { error: "Prix non enregistré, réessayez." };
  } else if (input.act === "republier") {
    const { data: item } = await supabase.from("items").select("current_price_cents").eq("id", input.itemId).single();
    await supabase.from("listings").update({ ended_at: now.toISOString(), end_reason: "republie" }).eq("id", input.listingId);
    const { error } = await supabase.from("listings").insert({ item_id: input.itemId, listed_at: now.toISOString(), listed_price_cents: item?.current_price_cents ?? null });
    if (error) return { error: "Republication non notée, réessayez." };
  }

  const snooze = input.act === "reporter";
  const { error } = await supabase.from("reminders").upsert(
    {
      account_id: accountId,
      item_id: input.itemId,
      kind: input.act === "republier" ? "republier" : "reexaminer_prix",
      dedupe_key: lifecycleKey(input.listingId, input.day),
      due_at: new Date(now.getTime() + (snooze ? 3 : 0) * 86_400_000).toISOString(),
      status: snooze ? "reporte" : input.act === "ignorer" ? "annule" : "fait",
      completed_at: snooze ? null : now.toISOString(),
      note: `Cycle de vie J+${input.day}`,
    },
    { onConflict: "account_id,dedupe_key" },
  );
  if (error) return { error: "Étape non enregistrée, réessayez." };
  // Le prix vient d'être revu : le rappel « réexaminer le prix » en attente est fait aussi.
  if (!snooze) {
    await supabase
      .from("reminders")
      .update({ status: "fait", completed_at: now.toISOString() })
      .eq("item_id", input.itemId)
      .eq("status", "a_faire")
      .like("dedupe_key", "reexam:%");
  }
  refresh();
  return {};
}

// ---------- Modèles d'annonce nommés ----------

export async function saveListingTemplate(_prev: FormState, formData: FormData): Promise<FormState & { id?: string }> {
  const supabase = await createClient();
  const accountId = await getCurrentAccountId();
  if (!supabase || !accountId) return { error: "Base de données non branchée." };
  const id = String(formData.get("id") ?? "") || null;
  const name = String(formData.get("name") ?? "").trim();
  const categoryKey = String(formData.get("category_key") ?? "") || null;
  const title = String(formData.get("title_template") ?? "").replace(/\r\n/g, "\n").trim();
  const description = String(formData.get("description_template") ?? "").replace(/\r\n/g, "\n").trim();
  if (!name) return { error: "Donnez un nom au modèle (ex. « Jean Levi’s »)." };
  if (!title || !description) return { error: "Le titre et la description ne peuvent pas être vides." };
  if (categoryKey && !resolveCategory(categoryKey)) return { error: "Catégorie inconnue." };
  const row = { name, category_key: categoryKey, title_template: title, description_template: description };
  const res = id
    ? await supabase.from("listing_templates").update(row).eq("id", id).select("id").single()
    : await supabase.from("listing_templates").insert({ ...row, account_id: accountId }).select("id").single();
  if (res.error) return { error: res.error.code === "42P01" || res.error.code === "PGRST205" ? NOT_READY : "Modèle non enregistré, réessayez." };
  refresh();
  return { saved: true, id: res.data.id };
}

export async function deleteListingTemplate(id: string): Promise<{ error?: string }> {
  const supabase = await createClient();
  if (!supabase) return { error: "Base de données non branchée." };
  const { error } = await supabase.from("listing_templates").delete().eq("id", id);
  if (error) return { error: "Modèle non supprimé, réessayez." };
  refresh();
  return {};
}

/** Modèle choisi pour un article (null = automatique). */
export async function setItemTemplate(itemId: string, templateId: string | null): Promise<{ error?: string }> {
  const supabase = await createClient();
  if (!supabase) return { error: "Base de données non branchée." };
  const { error } = await supabase.from("items").update({ listing_template_id: templateId }).eq("id", itemId);
  if (error) return { error: NOT_READY };
  refresh();
  return {};
}

/** Oublie la description enregistrée : elle sera de nouveau écrite par le modèle. */
export async function resetDescriptionToTemplate(itemId: string): Promise<{ error?: string }> {
  const supabase = await createClient();
  if (!supabase) return { error: "Base de données non branchée." };
  const { error } = await supabase.from("items").update({ description: null }).eq("id", itemId);
  if (error) return { error: "Non enregistré, réessayez." };
  refresh();
  return {};
}
