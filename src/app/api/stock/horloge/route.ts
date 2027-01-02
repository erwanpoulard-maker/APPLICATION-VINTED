import { createClient } from "@supabase/supabase-js";
import { messageDe, sendToDevice, type PushDevice } from "@/lib/stock/push";
import type { Database } from "@/lib/supabase/database.types";
import { isSupabaseConfigured, supabasePublishableKey, supabaseUrl } from "@/lib/supabase/env";

/**
 * Appelé par l'horloge de la base, même quand votre PC est éteint : envoie sur votre téléphone les alertes en attente
 * (vendu et à recommander, annonce à retirer, surveillance arrêtée). Le jeton n'est connu que de la base, qui ne rend
 * rien sans lui et ne donne chaque alerte qu'une fois. Un appel sans le bon jeton n'apprend rien et n'envoie rien.
 */
export const maxDuration = 60;

interface Envoi {
  alertes: { kind: string; title: string; body: string; productId: string | null }[];
  cles: { publicKey: string; privateKey: string };
  appareils: PushDevice[];
}

export async function POST(request: Request) {
  const jeton = request.headers.get("x-vendia-jeton") ?? "";
  if (!isSupabaseConfigured || !/^[0-9a-f]{64}$/.test(jeton)) return new Response(null, { status: 404 });
  const supabase = createClient<Database>(supabaseUrl, supabasePublishableKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error } = await supabase.rpc("horloge_envois", { p_jeton: jeton });
  if (error || !Array.isArray(data)) return new Response(null, { status: 404 });
  const origin = new URL(request.url).origin;
  let sent = 0;
  for (const e of data as unknown as Envoi[]) {
    const messages = e.alertes.map((a) => messageDe(a, origin));
    for (const r of await Promise.all(e.appareils.map((d) => sendToDevice(d, e.cles, messages)))) sent += r.sent;
  }
  return Response.json({ sent });
}
