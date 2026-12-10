"use server";

import { createClient, getCurrentAccountId } from "@/lib/supabase/server";
import { ensureCategory } from "@/lib/catalog/ensure";
import { MEASURE_LABELS, type MeasureKey } from "@/lib/catalog/vinted";

/** Enregistre les mesures d'un article (en cm). Une case vide efface la mesure. */
export async function saveMeasures(itemId: string, values: Record<string, string>): Promise<{ error?: string }> {
  const supabase = await createClient();
  const accountId = await getCurrentAccountId();
  if (!supabase || !accountId) return { error: "Base de données non branchée." };

  const parsed: { key: MeasureKey; value: number | null }[] = [];
  for (const [key, raw] of Object.entries(values)) {
    if (!(key in MEASURE_LABELS)) continue;
    const text = raw.trim().replace(",", ".").replace(/\s*cm$/i, "");
    if (!text) {
      parsed.push({ key: key as MeasureKey, value: null });
      continue;
    }
    const value = Number(text);
    if (!Number.isFinite(value) || value <= 0 || value > 500) return { error: `${MEASURE_LABELS[key as MeasureKey]} : « ${raw} » illisible` };
    parsed.push({ key: key as MeasureKey, value: Math.round(value * 10) / 10 });
  }

  const { data: item } = await supabase.from("items").select("category_id, categories(key)").eq("id", itemId).single();
  const key = item?.categories?.key;
  if (!item?.category_id || !key) return { error: "Choisissez d’abord la catégorie de l’article." };
  // Crée les mesures de la catégorie si elles n'existent pas encore dans le compte.
  await ensureCategory(supabase, accountId, key);
  const { data: defs } = await supabase.from("measure_definitions").select("id, key").eq("category_id", item.category_id);
  const byKey = new Map((defs ?? []).map((d) => [d.key, d.id]));

  const toSave = parsed.flatMap((m) => (m.value != null && byKey.has(m.key) ? [{ item_id: itemId, measure_definition_id: byKey.get(m.key)!, value_cm: m.value }] : []));
  const toClear = parsed.flatMap((m) => (m.value == null && byKey.has(m.key) ? [byKey.get(m.key)!] : []));
  if (toSave.length) {
    const { error } = await supabase.from("item_measurements").upsert(toSave, { onConflict: "item_id,measure_definition_id" });
    if (error) return { error: "Mesures non enregistrées, réessayez." };
  }
  if (toClear.length) await supabase.from("item_measurements").delete().eq("item_id", itemId).in("measure_definition_id", toClear);
  return {};
}
