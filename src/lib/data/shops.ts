import "server-only";

import { createClient } from "@/lib/supabase/server";

export interface Shop {
  id: string;
  name: string;
  prefix: string;
  vintedMemberId: string | null;
  vintedLogin: string | null;
  active: boolean;
}

/** Les boutiques de l'utilisateur. Vide si la base n'a pas encore « ajout-boutiques.sql ». */
export async function listShops(): Promise<{ shops: Shop[]; ready: boolean }> {
  const supabase = await createClient();
  if (!supabase) return { shops: [], ready: false };
  const { data, error } = await supabase.rpc("my_shops");
  if (error) return { shops: [], ready: false };
  return {
    ready: true,
    shops: (data ?? []).map((s) => ({
      id: s.id,
      name: s.name,
      prefix: s.prefix ?? "A",
      vintedMemberId: s.vinted_member_id,
      vintedLogin: s.vinted_login,
      active: s.active,
    })),
  };
}
