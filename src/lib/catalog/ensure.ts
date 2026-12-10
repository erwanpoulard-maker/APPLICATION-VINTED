import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";
import { MEASURE_LABELS, resolveCategory } from "./vinted";

/**
 * Crée au besoin, dans le compte, la catégorie du catalogue Vinted et ses
 * mesures (tables categories et measure_definitions, propres au compte).
 * Idempotent : rappeler la fonction ne crée aucun doublon.
 * Fonctionne avec le client du navigateur comme avec celui du serveur.
 */
export async function ensureCategory(supabase: SupabaseClient<Database>, accountId: string, key: string): Promise<string | null> {
  const c = resolveCategory(key);
  if (!c) return null;
  const { data, error } = await supabase
    .from("categories")
    .upsert(
      // La clé reçue est gardée telle quelle : un article rangé sous une ancienne
      // clé (catalogue précédent) retrouve ainsi sa ligne et ses mesures.
      { account_id: accountId, key, name: c.labels.at(-1)!, vinted_path: c.path, sort_order: 0 },
      { onConflict: "account_id,key" },
    )
    .select("id")
    .single();
  if (error || !data) return null;
  if (c.measures.length) {
    await supabase.from("measure_definitions").upsert(
      c.measures.map((m, i) => ({ category_id: data.id, key: m, label: MEASURE_LABELS[m], required: false, sort_order: (i + 1) * 10 })),
      { onConflict: "category_id,key", ignoreDuplicates: true },
    );
  }
  return data.id;
}
