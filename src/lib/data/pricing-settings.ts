import "server-only";

import { createClient } from "@/lib/supabase/server";

/** Marge minimale par article (réglages), en centimes. 0 si non réglée ou base pas encore à jour. */
export async function getMinMarginCents(): Promise<number> {
  const supabase = await createClient();
  if (!supabase) return 0;
  const { data, error } = await supabase.from("account_settings").select("min_margin_cents").limit(1).maybeSingle();
  if (error || !data) return 0;
  return data.min_margin_cents ?? 0;
}
