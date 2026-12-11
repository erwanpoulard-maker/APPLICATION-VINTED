import "server-only";

import { createClient } from "@/lib/supabase/server";
import { AFTERSALE_STEPS, mergeReplies, parseBundleDiscounts, type BundleDiscount, type ReplyTemplate } from "@/lib/domain/replies";

/**
 * Lectures pour les messages aux acheteurs. Tant que ajout-messages.sql n'a
 * pas été passé, les réponses de départ et les réglages par défaut servent.
 */

export interface MessagingSettings {
  shippingDays: number[];
  cutoff: string;
  discounts: BundleDiscount[];
  dbReady: boolean;
}

export async function getMessagingSettings(): Promise<MessagingSettings> {
  const fallback: MessagingSettings = { shippingDays: [1, 2, 3, 4, 5, 6], cutoff: "14:00", discounts: [], dbReady: false };
  const supabase = await createClient();
  if (!supabase) return fallback;
  const { data, error } = await supabase.from("account_settings").select("shipping_days, shipping_cutoff, vinted_bundle_discounts").limit(1).maybeSingle();
  if (error || !data) return fallback;
  return {
    shippingDays: data.shipping_days?.length ? data.shipping_days : fallback.shippingDays,
    cutoff: data.shipping_cutoff || fallback.cutoff,
    discounts: parseBundleDiscounts(data.vinted_bundle_discounts),
    dbReady: true,
  };
}

export async function listReplies(): Promise<ReplyTemplate[]> {
  const supabase = await createClient();
  if (!supabase) return mergeReplies([]);
  const { data, error } = await supabase.from("reply_templates").select("key, label, body, uses, sales").order("sort_order").order("label");
  return mergeReplies(error ? [] : (data ?? []));
}

/** Relances échues (et combien viendront plus tard), avec l'heure du calcul. */
export async function listDueFollowups() {
  const rows = await listOpenFollowups();
  const now = Date.now();
  return { due: rows.filter((f) => Date.parse(f.due_at) <= now), laterCount: rows.filter((f) => Date.parse(f.due_at) > now).length, now };
}

async function listOpenFollowups() {
  const supabase = await createClient();
  if (!supabase) return [];
  const { data, error } = await supabase
    .from("buyer_followups")
    .select("id, buyer, offer_cents, note, due_at, created_at, items(code, title, current_price_cents)")
    .eq("status", "a_faire")
    .order("due_at")
    .limit(200);
  if (error) return [];
  return data ?? [];
}

export interface AftersaleRow {
  itemId: string;
  code: string;
  title: string | null;
  status: "vendu" | "expedie";
  step: (typeof AFTERSALE_STEPS)[number];
  since: string | null;
}

const DAY = 86_400_000;

/** Prochain message d'après-vente pour chaque article vendu ou expédié récemment. */
export async function getAftersaleToDo(): Promise<AftersaleRow[]> {
  const supabase = await createClient();
  if (!supabase) return [];
  const since = new Date(Date.now() - 45 * DAY).toISOString();
  const { data: items } = await supabase
    .from("items")
    .select("id, code, title, status, updated_at, sales(sold_at), item_status_history(to_status, changed_at)")
    .is("deleted_at", null)
    .in("status", ["vendu", "expedie"])
    .gte("updated_at", since)
    .limit(300);
  if (!items?.length) return [];
  const { data: rem } = await supabase.from("reminders").select("dedupe_key").like("dedupe_key", "apres:%").in("status", ["fait", "annule"]);
  const closed = new Set((rem ?? []).map((r) => r.dedupe_key));
  const now = Date.now();
  const out: AftersaleRow[] = [];
  for (const i of items) {
    const done = (k: string) => closed.has(`apres:${i.id}:${k}`);
    if (done("litige") && i.status === "expedie") continue;
    const shippedAt = (i.item_status_history ?? [])
      .filter((h) => h.to_status === "expedie")
      .map((h) => h.changed_at)
      .sort()
      .at(-1);
    const soldAt = (Array.isArray(i.sales) ? i.sales[0] : i.sales)?.sold_at ?? null;
    let key: string | null = null;
    if (i.status === "vendu") key = done("merci") ? null : "merci";
    else if (!done("depose")) key = "depose";
    else if (!done("avis") && !done("litige") && shippedAt && now - Date.parse(shippedAt) >= 3 * DAY) key = "avis";
    if (shippedAt && now - Date.parse(shippedAt) > 30 * DAY) key = null;
    const step = AFTERSALE_STEPS.find((s) => s.key === key);
    if (step) out.push({ itemId: i.id, code: i.code, title: i.title, status: i.status as "vendu" | "expedie", step, since: shippedAt ?? soldAt });
  }
  return out;
}

/** Articles en vente, pour composer un lot. */
export async function listItemsForBundle() {
  const supabase = await createClient();
  if (!supabase) return [];
  const [{ data }, margin] = await Promise.all([
    supabase
      .from("items")
      .select("code, title, current_price_cents, target_price_cents, floor_price_cents, purchase_price_cents")
      .is("deleted_at", null)
      .in("status", ["publie", "reserve", "en_pause"])
      .not("current_price_cents", "is", null)
      .order("item_number")
      .limit(500),
    supabase.from("account_settings").select("min_margin_cents").limit(1).maybeSingle(),
  ]);
  const minMargin = margin.data?.min_margin_cents ?? 0;
  return (data ?? []).map((i) => ({
    code: i.code,
    title: i.title,
    levels: { listed: i.current_price_cents!, target: i.target_price_cents, floor: i.floor_price_cents, purchase: i.purchase_price_cents, minMargin },
  }));
}
