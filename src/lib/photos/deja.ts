import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";

/**
 * Parmi ces photos (par empreinte), celles qui sont déjà dans un article, avec le numéro de l'article.
 * On ré-importe souvent tout le dossier : seules les nouvelles photos sont à ranger.
 * Les photos d'un article supprimé sont libres, elles peuvent refaire un article.
 */
export async function dejaRangees(supabase: SupabaseClient<Database>, ids: string[]): Promise<Map<string, string | null>> {
  const trouvees = new Map<string, string | null>();
  for (let i = 0; i < ids.length; i += 100) {
    const { data } = await supabase
      .from("photos")
      .select("original_sha256, article:items!photos_item_id_fkey(numero, deleted_at)")
      .in("original_sha256", ids.slice(i, i + 100))
      .neq("state", "corbeille")
      .not("item_id", "is", null);
    for (const p of data ?? []) if (p.article && !p.article.deleted_at) trouvees.set(p.original_sha256, p.article.numero);
  }
  return trouvees;
}
