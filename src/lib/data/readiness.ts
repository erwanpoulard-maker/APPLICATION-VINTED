import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import { DEFAULT_CONDITION } from "@/lib/domain/completion";
import { sizesFor } from "@/lib/catalog/vinted";
import type { Database } from "@/lib/supabase/database.types";
import { photoCheckSentence, type PhotoCheck } from "@/lib/domain/photo-check";
import { missingForPublish } from "@/lib/domain/publish-plan";
import type { ItemStatus } from "@/lib/domain/status";
import { getPhotoChecks } from "./photo-checks";

/**
 * « Prêt à publier » se calcule : un article en création est prêt dès que sa
 * fiche a tout ce que Vinted demande (titre, prix, photos, catégorie, état,
 * taille) et que ses photos sont complètes. Avant, le statut enregistré restait
 * « À préparer » même quand tout était rempli, et chaque page disait autre chose.
 */

export const CREATION_STATUSES: ItemStatus[] = ["brouillon", "photos_a_valider", "pret"];

export interface Readiness {
  /** Ce qui manque, en mots simples (« prix », « état », « photos à compléter »). */
  missing: string[];
  photoCheck: PhotoCheck | null;
  photoNote: string | null;
}

/** Statut affiché : un article en création devient « Prêt à publier » ou « À préparer » selon sa fiche. */
export function readyStatus(status: ItemStatus, readiness: Readiness | undefined): ItemStatus {
  if (!CREATION_STATUSES.includes(status) || !readiness) return status;
  return readiness.missing.length === 0 ? "pret" : "brouillon";
}

export async function getReadiness(supabase: SupabaseClient<Database>, itemIds: string[]): Promise<Map<string, Readiness>> {
  const out = new Map<string, Readiness>();
  const ids = [...new Set(itemIds)];
  if (ids.length === 0) return out;
  const checks = await getPhotoChecks(supabase, ids);
  for (let i = 0; i < ids.length; i += 150) {
    const chunk = ids.slice(i, i + 150);
    const { data, error } = await supabase
      .from("items")
      .select("id, title, current_price_cents, condition, size_label, categories(key)")
      .in("id", chunk);
    if (error) throw error;
    for (const r of data ?? []) {
      const check = checks.get(r.id) ?? null;
      const key = r.categories?.key ?? null;
      const missing = missingForPublish({
        title: r.title,
        priceCents: r.current_price_cents,
        photoCount: check?.count ?? 0,
        categoryKey: key,
        // Sans état noté, c'est son état par défaut (« Très bon état ») : rien à demander.
        condition: r.condition ?? DEFAULT_CONDITION,
        sizeLabel: r.size_label,
        needsSize: sizesFor(key).length > 1,
      });
      const photoNote = check?.needsWork ? photoCheckSentence(check) : null;
      if (photoNote) missing.push("photos à compléter");
      out.set(r.id, { missing, photoCheck: check, photoNote });
    }
  }
  return out;
}
