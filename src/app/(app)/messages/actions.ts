"use server";

import { refresh } from "next/cache";
import { createClient, getCurrentAccountId } from "@/lib/supabase/server";
import { DEFAULT_REPLIES, mergeReplies, parseBundleDiscounts } from "@/lib/domain/replies";
import { parseEurosToCents } from "@/lib/money";
import { loadReplyContext } from "@/lib/data/reply-context";
import type { ReplyContext } from "@/lib/domain/reply-context";

/**
 * Messages aux acheteurs. Rien n'est envoyé : ces actions notent seulement
 * ce que l'utilisateur a copié, relancé ou envoyé lui-même sur Vinted.
 */

const NOT_READY = "La base doit d’abord être mise à jour : passez le fichier ajout-messages.sql dans Supabase (voir le message de la mise à jour).";

export interface FormState {
  error?: string;
  saved?: boolean;
}

async function ctx() {
  const supabase = await createClient();
  const accountId = await getCurrentAccountId();
  return supabase && accountId ? { supabase, accountId } : null;
}

export async function saveReply(_prev: FormState, formData: FormData): Promise<FormState> {
  const c = await ctx();
  if (!c) return { error: "Base de données non branchée." };
  let key = String(formData.get("key") ?? "").trim();
  const label = String(formData.get("label") ?? "").trim();
  const body = String(formData.get("body") ?? "").replace(/\r\n/g, "\n").trim();
  if (!label || !body) return { error: "Donnez un nom et un texte à la réponse." };
  if (!key) key = `perso_${Date.now().toString(36)}`;
  const { error } = await c.supabase
    .from("reply_templates")
    .upsert({ account_id: c.accountId, key, label, body }, { onConflict: "account_id,key", ignoreDuplicates: false });
  if (error) return { error: NOT_READY };
  refresh();
  return { saved: true };
}

/** Réponse de départ : revient au texte d'origine. Réponse personnelle : supprimée. */
export async function resetReply(key: string): Promise<{ error?: string }> {
  const c = await ctx();
  if (!c) return { error: "Base de données non branchée." };
  const { error } = await c.supabase.from("reply_templates").delete().eq("key", key);
  if (error) return { error: NOT_READY };
  refresh();
  return {};
}

/** Compte les réponses copiées, et celles qui ont mené à une vente (pour voir lesquelles marchent). */
export async function countReply(key: string, kind: "use" | "sale"): Promise<{ error?: string }> {
  const c = await ctx();
  if (!c) return {};
  const { data: row, error } = await c.supabase.from("reply_templates").select("id, uses, sales").eq("key", key).maybeSingle();
  if (error) return {}; // base pas encore à jour : on ne compte pas, sans gêner
  if (row) {
    await c.supabase
      .from("reply_templates")
      .update(kind === "use" ? { uses: row.uses + 1 } : { sales: row.sales + 1 })
      .eq("id", row.id);
  } else {
    // Texte vide : la ligne ne garde que les compteurs, le texte de départ reste celui du code (et ses corrections).
    const d = mergeReplies([]).find((r) => r.key === key) ?? DEFAULT_REPLIES[0];
    await c.supabase.from("reply_templates").insert({ account_id: c.accountId, key, label: d.label, body: "", uses: kind === "use" ? 1 : 0, sales: kind === "sale" ? 1 : 0 });
  }
  if (kind === "sale") refresh();
  return {};
}

export async function saveMessagingSettings(_prev: FormState, formData: FormData): Promise<FormState> {
  const c = await ctx();
  if (!c) return { error: "Base de données non branchée." };
  const days = formData.getAll("ship_days").map(Number);
  const cutoff = String(formData.get("cutoff") ?? "");
  if (!days.length) return { error: "Choisissez au moins un jour de dépôt." };
  if (!/^[0-2]\d:[0-5]\d$/.test(cutoff)) return { error: "Heure limite illisible (ex. 14:00)." };
  const discounts = parseBundleDiscounts(
    [0, 1, 2].map((i) => ({ min: Number(formData.get(`min_${i}`)), percent: Number(String(formData.get(`pct_${i}`) ?? "").replace(",", ".")) })),
  );
  const { error } = await c.supabase
    .from("account_settings")
    .update({ shipping_days: days, shipping_cutoff: cutoff, vinted_bundle_discounts: JSON.parse(JSON.stringify(discounts)) })
    .eq("account_id", c.accountId);
  if (error) return { error: NOT_READY };
  refresh();
  return { saved: true };
}

/** « J'ai fait une offre à tel acheteur » : rappel dans 24 h s'il ne répond pas. */
export async function addFollowup(_prev: FormState, formData: FormData): Promise<FormState> {
  const c = await ctx();
  if (!c) return { error: "Base de données non branchée." };
  const itemId = String(formData.get("item_id") ?? "") || null;
  const buyer = String(formData.get("buyer") ?? "").trim() || null;
  const offerRaw = String(formData.get("offer") ?? "").trim();
  const offer = offerRaw ? parseEurosToCents(offerRaw) : null;
  if (offerRaw && offer == null) return { error: `Montant illisible : « ${offerRaw} »` };
  const hours = Number(formData.get("hours") ?? 24) || 24;
  const { error } = await c.supabase.from("buyer_followups").insert({
    account_id: c.accountId,
    item_id: itemId,
    buyer,
    offer_cents: offer,
    note: String(formData.get("note") ?? "").trim() || null,
    due_at: new Date(Date.now() + hours * 3600_000).toISOString(),
  });
  if (error) return { error: NOT_READY };
  refresh();
  return { saved: true };
}

export async function closeFollowup(id: string, status: "fait" | "annule"): Promise<{ error?: string }> {
  const c = await ctx();
  if (!c) return { error: "Base de données non branchée." };
  const { error } = await c.supabase.from("buyer_followups").update({ status }).eq("id", id);
  if (error) return { error: "Non enregistré, réessayez." };
  refresh();
  return {};
}

/** Étape d'après-vente envoyée (ou litige : plus jamais de demande d'avis pour cet article). */
export async function aftersaleAct(itemId: string, step: string, act: "fait" | "litige"): Promise<{ error?: string }> {
  const c = await ctx();
  if (!c) return { error: "Base de données non branchée." };
  const key = act === "litige" ? "litige" : step;
  const now = new Date().toISOString();
  const { error } = await c.supabase.from("reminders").upsert(
    { account_id: c.accountId, item_id: itemId, kind: "perso", dedupe_key: `apres:${itemId}:${key}`, due_at: now, status: "fait", completed_at: now, note: act === "litige" ? "Litige : pas de demande d’avis" : `Après-vente : ${step}` },
    { onConflict: "account_id,dedupe_key" },
  );
  if (error) return { error: "Non enregistré, réessayez." };
  refresh();
  return {};
}

/** Réponses remplies pour un article, quand on colle le message d'un acheteur. Lecture seule. */
export async function prepareReplies(code: string): Promise<ReplyContext | null> {
  return loadReplyContext(code);
}
