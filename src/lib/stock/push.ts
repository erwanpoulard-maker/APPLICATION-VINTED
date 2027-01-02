import "server-only";

import { generateVAPIDKeys, sendNotification } from "web-push";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";
import { lienAlerte } from "./evaluate";
import { isPushEndpoint } from "./push-host";

/**
 * Notifications sur le téléphone (Web Push, le standard des navigateurs : iPhone avec
 * Vendia sur l'écran d'accueil, Chrome sur PC ou Android). Aucune clé à créer à la main :
 * la paire de clés est générée au premier usage et rangée dans la base, au nom de la personne.
 */

type Client = SupabaseClient<Database>;

/** Adresse donnée aux services de notification (Apple, Google) pour savoir qui envoie. */
const SUBJECT = "https://application-vinted.vercel.app";

export async function ensurePushKey(supabase: Client): Promise<string | null> {
  const { data, error } = await supabase.from("push_keys").select("public_key").maybeSingle();
  if (error) return null;
  if (data) return data.public_key;
  const keys = generateVAPIDKeys();
  const insert = await supabase.from("push_keys").insert({ public_key: keys.publicKey, private_key: keys.privateKey });
  if (!insert.error) return keys.publicKey;
  // Créée entre-temps (deux onglets) : on relit.
  const again = await supabase.from("push_keys").select("public_key").maybeSingle();
  return again.data?.public_key ?? null;
}

export interface PushMessage {
  title: string;
  body: string;
  /** La page ouverte quand on touche l'alerte. */
  url: string;
  /** Le nom du bouton sous l'alerte (Android, PC). */
  action?: string;
}
export interface PushDevice {
  endpoint: string;
  p256dh: string;
  auth: string;
}

/**
 * Envoie les messages à un appareil. Le contenu suit aussi le format « Declarative Web Push » d'Apple :
 * affiché même si le service worker de Vendia ne répond pas. « parti » : l'appareil s'est désabonné (404 / 410).
 */
export async function sendToDevice(device: PushDevice, keys: { publicKey: string; privateKey: string }, messages: PushMessage[], badge?: number): Promise<{ sent: number; parti: boolean }> {
  if (!isPushEndpoint(device.endpoint)) return { sent: 0, parti: false };
  const list =
    messages.length > 3
      ? [{ title: `${messages.length} alertes Dropshipping`, body: messages.map((m) => m.title).slice(0, 4).join(" · "), url: new URL("/recherche/mise-en-vente", messages[0].url).href }]
      : messages;
  let sent = 0;
  for (const m of list) {
    const payload = JSON.stringify({
      web_push: 8030,
      notification: {
        title: m.title.slice(0, 120), body: m.body.slice(0, 300), navigate: m.url, lang: "fr", dir: "ltr",
        ...(m.action ? { actions: [{ action: "ouvrir", title: m.action, navigate: m.url }] } : {}),
      },
      ...(badge != null ? { app_badge: badge } : {}),
    });
    try {
      await sendNotification({ endpoint: device.endpoint, keys: { p256dh: device.p256dh, auth: device.auth } }, payload, {
        vapidDetails: { subject: SUBJECT, ...keys },
        TTL: 2 * 24 * 3600,
        urgency: "high",
        timeout: 8000,
      });
      sent++;
    } catch (error) {
      const status = (error as { statusCode?: number }).statusCode;
      if (status === 404 || status === 410) return { sent, parti: true };
      console.error("notification:", status ?? error);
    }
  }
  return { sent, parti: false };
}

/** Envoie les messages à tous les appareils abonnés de la personne connectée. Un appareil désabonné est oublié. */
export async function pushToDevices(supabase: Client, messages: PushMessage[], badge?: number): Promise<{ sent: number; devices: number }> {
  if (!messages.length) return { sent: 0, devices: 0 };
  const [keysRes, subsRes] = await Promise.all([
    supabase.from("push_keys").select("public_key, private_key").maybeSingle(),
    supabase.from("push_subscriptions").select("id, endpoint, p256dh, auth"),
  ]);
  const keys = keysRes.data;
  const subs = subsRes.data ?? [];
  if (!keys || !subs.length) return { sent: 0, devices: subs.length };
  const results = await Promise.all(
    subs.map(async (s) => {
      const r = await sendToDevice(s, { publicKey: keys.public_key, privateKey: keys.private_key }, messages, badge);
      if (r.parti) await supabase.from("push_subscriptions").delete().eq("id", s.id);
      else if (r.sent) await supabase.from("push_subscriptions").update({ last_ok_at: new Date().toISOString() }).eq("id", s.id);
      return r.sent;
    }),
  );
  return { sent: results.reduce((a, b) => a + b, 0), devices: subs.length };
}

/** Une alerte de la base, prête à partir sur le téléphone. */
export function messageDe(a: { kind: string; title: string; body: string; productId: string | null }, origin: string): PushMessage {
  const action = a.kind === "a_retirer" || a.body.includes("touchez pour la retirer") ? "Retirer de Vinted" : a.kind === "a_recommander" ? "Recommander" : undefined;
  return { title: a.title, body: a.body, url: origin + lienAlerte(a.kind, a.productId), action };
}
