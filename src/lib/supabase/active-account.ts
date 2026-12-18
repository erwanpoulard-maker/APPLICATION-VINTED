import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "./database.types";

/**
 * Boutique ouverte (une boutique = un compte Vinted : le sien, son frère, sa mère).
 * La base ne laisse voir et modifier que celle-ci ; c'est aussi là que Vendia range
 * ce qu'il crée. Tant que la base n'a pas reçu le fichier « ajout-boutiques.sql »,
 * on retombe sur l'unique boutique.
 */
export async function activeAccountId(supabase: SupabaseClient<Database>): Promise<string | null> {
  const r = await supabase.rpc("current_account_id");
  if (!r.error) return r.data ?? null;
  const { data } = await supabase.from("account_members").select("account_id").limit(1).maybeSingle();
  return data?.account_id ?? null;
}
