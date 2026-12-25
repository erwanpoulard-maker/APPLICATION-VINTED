import "server-only";

import { generateVAPIDKeys, sendNotification } from "web-push";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";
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
}

/**
 * Envoie les messages à tous les appareils abonnés de la personne connectée.
 * Le contenu suit aussi le format « Declarative Web Push » d'Apple : affiché même si le
 * service worker de Vendia ne répond pas. Un appareil désabonné (404 / 410) est oublié.
 */
export async function pushToDevices(supabase: Client, messages: PushMessage[], options: { url: string; badge?: number }): Promise<{ sent: number; devices: number }> {
  if (!messages.length) return { sent: 0, devices: 0 };
  const [keysRes, subsRes] = await Promise.all([
    supabase.from("push_keys").select("public_key, private_key").maybeSingle(),
    supabase.from("push_subscriptions").select("id, endpoint, p256dh, auth"),
  ]);
  const keys = keysRes.data;
  const subs = (subsRes.data ?? []).filter((s) => isPushEndpoint(s.endpoint));
  if (!keys || !subs.length) return { sent: 0, devices: subs.length };
  const list = messages.length > 3 ? [{ title: `${messages.length} alertes de stock`, body: messages.map((m) => m.title).slice(0, 4).join(" · ") }] : messages;
  let sent = 0;
  await Promise.all(
    subs.map(async (s) => {
      let ok = false;
      for (const m of list) {
        const payload = JSON.stringify({
          web_push: 8030,
          notification: { title: m.title.slice(0, 120), body: m.body.slice(0, 300), navigate: options.url, lang: "fr", dir: "ltr" },
          ...(options.badge != null ? { app_badge: options.badge } : {}),
        });
        try {
          await sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload, {
            vapidDetails: { subject: SUBJECT, publicKey: keys.public_key, privateKey: keys.private_key },
            TTL: 2 * 24 * 3600,
            urgency: "high",
            timeout: 8000,
          });
          ok = true;
          sent++;
        } catch (error) {
          const status = (error as { statusCode?: number }).statusCode;
          if (status === 404 || status === 410) {
            await supabase.from("push_subscriptions").delete().eq("id", s.id);
            return;
          }
          console.error("notification:", status ?? error);
        }
      }
      if (ok) await supabase.from("push_subscriptions").update({ last_ok_at: new Date().toISOString() }).eq("id", s.id);
    }),
  );
  return { sent, devices: subs.length };
}
