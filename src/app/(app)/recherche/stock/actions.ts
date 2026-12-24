"use server";

import { headers } from "next/headers";
import { refresh } from "next/cache";
import { createClient, getCurrentAccountId } from "@/lib/supabase/server";
import type { Database } from "@/lib/supabase/database.types";
import { cleanChoice, evaluate } from "@/lib/stock/evaluate";
import { parseTemuLink } from "@/lib/stock/link";
import { readSnapshotPage } from "@/lib/stock/page";
import { ensurePushKey, pushToDevices } from "@/lib/stock/push";
import { STOCK_NOT_READY, stockClient } from "@/lib/stock/store";

type Result = { error?: string };
type Update = Database["public"]["Tables"]["sourcing_products"]["Update"];
const NO_DB = "Base de données non branchée.";
const SIGNED_OUT = "Reconnectez-vous à Vendia.";

async function ctx() {
  const supabase = await createClient();
  const accountId = await getCurrentAccountId();
  return supabase && accountId ? { supabase, accountId } : null;
}

/** Suivre (ou ne plus suivre) le stock Temu d'un produit. */
export async function setStockWatch(id: string, on: boolean): Promise<Result> {
  const c = await ctx();
  if (!c) return { error: NO_DB };
  const { error } = await c.supabase.from("sourcing_products").update({ stock_watch: on === true }).eq("id", id);
  if (error) return { error: STOCK_NOT_READY };
  refresh();
  return {};
}

/** Taille (et couleur) voulue. L'état est recalculé tout de suite avec la dernière page lue, sans alerte. */
export async function setStockChoice(id: string, raw: Record<string, string>): Promise<Result> {
  const c = await ctx();
  if (!c) return { error: NO_DB };
  const choice = cleanChoice(raw);
  const { data, error } = await c.supabase.from("sourcing_products").select("stock_state, stock_snapshot").eq("id", id).maybeSingle();
  if (error) return { error: STOCK_NOT_READY };
  if (!data) return { error: "Produit introuvable (changé de boutique ?)." };
  const patch: Update = { stock_choice: choice };
  const page = readSnapshotPage(data.stock_snapshot);
  if (page) {
    const next = evaluate(page, choice);
    patch.stock_state = next.state;
    patch.stock_left = next.left;
    patch.stock_price_cents = next.priceCents;
    if (next.state !== data.stock_state) patch.stock_since = new Date().toISOString();
  }
  const r = await c.supabase.from("sourcing_products").update(patch).eq("id", id);
  if (r.error) return { error: STOCK_NOT_READY };
  refresh();
  return {};
}

/** Lien de partage de l'application Temu (temu.to) : on demande à temu.to vers quelle page produit il mène. */
async function resolveShare(url: string) {
  let current = url;
  for (let hop = 0; hop < 4; hop++) {
    let res: Response;
    try {
      res = await fetch(current, { redirect: "manual", cache: "no-store", signal: AbortSignal.timeout(4000) });
    } catch {
      return null;
    }
    const location = res.headers.get("location");
    if (!location) return null;
    current = new URL(location, current).href;
    const link = parseTemuLink(current);
    if (!link) return null;
    if (!link.share) return link;
  }
  return null;
}

/** Lien Temu collé pour un produit (page produit ou lien « Partager » de l'application). Le suivi démarre. */
export async function saveTemuLink(id: string, raw: string): Promise<Result> {
  const c = await ctx();
  if (!c) return { error: NO_DB };
  let link = parseTemuLink(raw);
  if (!link) return { error: "Ce n’est pas un lien de produit Temu. Ouvrez le produit sur Temu, puis « Partager » et « Copier le lien » (ou copiez l’adresse dans Chrome)." };
  if (link.share) link = (await resolveShare(link.url)) ?? link;
  const { error } = await c.supabase
    .from("sourcing_products")
    .update({
      temu_url: link.url,
      temu_goods_id: link.goodsId,
      stock_watch: true,
      stock_state: "inconnu",
      stock_snapshot: null,
      stock_checked_at: null,
      stock_left: null,
      stock_price_cents: null,
      stock_since: null,
      stock_problem: null,
      stock_problem_at: null,
    })
    .eq("id", id);
  if (error) return { error: error.code === "23505" ? "Ce produit Temu est déjà dans votre liste." : STOCK_NOT_READY };
  refresh();
  return {};
}

/** Alertes vues (toutes, ou celles affichées). La page ne se recharge pas : les nouvelles restent signalées jusqu'à la prochaine visite. */
export async function markAlertsSeen(ids?: string[]): Promise<Result> {
  const supabase = await stockClient();
  if (!supabase) return { error: SIGNED_OUT };
  let q = supabase.from("stock_alerts").update({ seen_at: new Date().toISOString() }).is("seen_at", null);
  if (ids?.length) q = q.in("id", ids.filter((x) => typeof x === "string").slice(0, 200));
  const { error } = await q;
  return error ? { error: STOCK_NOT_READY } : {};
}

/** Efface les alertes déjà vues. */
export async function clearSeenAlerts(): Promise<Result> {
  const supabase = await stockClient();
  if (!supabase) return { error: SIGNED_OUT };
  const { error } = await supabase.from("stock_alerts").delete().not("seen_at", "is", null);
  if (error) return { error: STOCK_NOT_READY };
  refresh();
  return {};
}

/** Fréquence des vérifications automatiques de la boutique ouverte. */
export async function saveStockHours(hours: number): Promise<Result> {
  const c = await ctx();
  if (!c) return { error: NO_DB };
  const h = Math.round(Number(hours));
  if (![3, 6, 12, 24].includes(h)) return { error: "Choisissez 3, 6, 12 ou 24 heures." };
  const { error } = await c.supabase.from("account_settings").update({ stock_check_hours: h }).eq("account_id", c.accountId);
  if (error) return { error: STOCK_NOT_READY };
  refresh();
  return {};
}

// --- Alertes sur le téléphone (Web Push) ---

/** Clé publique à donner au navigateur pour s'abonner (créée au premier usage). */
export async function pushPublicKey(): Promise<{ key: string | null; error?: string }> {
  const supabase = await stockClient();
  if (!supabase) return { key: null, error: SIGNED_OUT };
  const key = await ensurePushKey(supabase);
  return key ? { key } : { key: null, error: STOCK_NOT_READY };
}

/** Services de notification des navigateurs (Apple, Google, Mozilla, Microsoft) : aucune autre adresse n'est acceptée. */
const PUSH_HOSTS = [/(^|\.)push\.apple\.com$/, /^fcm\.googleapis\.com$/, /^android\.googleapis\.com$/, /(^|\.)push\.services\.mozilla\.com$/, /\.notify\.windows\.com$/];

export async function savePushSubscription(sub: { endpoint?: unknown; keys?: { p256dh?: unknown; auth?: unknown } }, device: string): Promise<Result> {
  const supabase = await stockClient();
  if (!supabase) return { error: SIGNED_OUT };
  const endpoint = typeof sub?.endpoint === "string" ? sub.endpoint : "";
  const p256dh = typeof sub?.keys?.p256dh === "string" ? sub.keys.p256dh : "";
  const auth = typeof sub?.keys?.auth === "string" ? sub.keys.auth : "";
  let host = "";
  try {
    const u = new URL(endpoint);
    if (u.protocol === "https:") host = u.hostname.toLowerCase();
  } catch {
    // adresse illisible
  }
  if (!host || !PUSH_HOSTS.some((re) => re.test(host)) || !p256dh || !auth || endpoint.length > 1000 || p256dh.length > 200 || auth.length > 100)
    return { error: "Cet appareil n’a pas donné d’adresse de notification valable." };
  const { error } = await supabase
    .from("push_subscriptions")
    .upsert({ endpoint, p256dh, auth, device: String(device || "").slice(0, 80) || null }, { onConflict: "user_id,endpoint" });
  return error ? { error: STOCK_NOT_READY } : {};
}

export async function removePushSubscription(endpoint: string): Promise<Result> {
  const supabase = await stockClient();
  if (!supabase) return { error: SIGNED_OUT };
  const { error } = await supabase.from("push_subscriptions").delete().eq("endpoint", String(endpoint || ""));
  return error ? { error: STOCK_NOT_READY } : {};
}

async function appOrigin(): Promise<string> {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host");
  const proto = h.get("x-forwarded-proto") ?? (host?.startsWith("localhost") ? "http" : "https");
  return host ? `${proto}://${host}` : "https://application-vinted.vercel.app";
}

/** Une alerte d'essai sur tous vos appareils abonnés. */
export async function sendTestPush(): Promise<{ error?: string; sent?: number; devices?: number }> {
  const supabase = await stockClient();
  if (!supabase) return { error: SIGNED_OUT };
  try {
    return await pushToDevices(supabase, [{ title: "Vendia · alerte d’essai", body: "Les alertes de stock arriveront ici, même Vendia fermé." }], { url: `${await appOrigin()}/recherche/stock` });
  } catch {
    return { error: "L’envoi n’a pas abouti, réessayez." };
  }
}
