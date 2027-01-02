"use server";

import { createClient, getCurrentAccountId } from "@/lib/supabase/server";
import { ensureCategory } from "@/lib/catalog/ensure";
import { MEASURE_LABELS, resolveCategory, type MeasureKey } from "@/lib/catalog/vinted";
import { loadSizeGuides } from "@/lib/sizing/for-item";
import { measuredSize, tailleEcrite } from "@/lib/sizing/measured";

/** Enregistre les mesures d'un article (en cm). Une case vide efface la mesure. */
export async function saveMeasures(
  itemId: string,
  values: Record<string, string>,
  /** Taille choisie par le vendeur sur la page (déduite ou tapée). Absente : un jean sans taille la reçoit d'après le barème. */
  size?: string | null,
): Promise<{ error?: string; size?: string }> {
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

  const { data: item } = await supabase.from("items").select("category_id, size_label, categories(key), brands(name), item_measurements(value_cm, measure_definitions(key))").eq("id", itemId).single();
  const key = item?.categories?.key;
  if (!item?.category_id || !key) return { error: "Choisissez d’abord la catégorie de l’article." };
  // Une taille venue des mesures d'avant suit les nouvelles ; une taille d'étiquette reste.
  const avant = Object.fromEntries((item.item_measurements ?? []).flatMap((m) => (m.measure_definitions ? [[m.measure_definitions.key, Number(m.value_cm)]] : [])));
  const suit = tailleEcrite(item.size_label ? await loadSizeGuides(supabase) : null, { categoryKey: key, brand: item.brands?.name, sizeLabel: item.size_label }, avant) === null;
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
  if (size !== undefined) {
    const chosen = size?.trim().slice(0, 60) || null;
    const { error } = await supabase.from("items").update({ size_label: chosen }).eq("id", itemId);
    if (error) return { error: "Taille non enregistrée, réessayez." };
    return chosen ? { size: chosen } : {};
  }
  const auto = await sizeFromMeasures(itemId, suit).catch(() => null);
  return auto ? { size: auto } : {};
}

/**
 * Taille d'après les mesures (jeans : barème en base ; hauts : repère moyen).
 * Elle remplit une case vide. Une taille d'étiquette n'est jamais remplacée :
 * un jean garde son W et reçoit seulement L et FR. `suit` : la taille notée
 * venait déjà des mesures, elle est recalculée.
 */
export async function sizeFromMeasures(itemId: string, suit = false): Promise<string | null> {
  const supabase = await createClient();
  if (!supabase) return null;
  const { data: item } = await supabase
    .from("items")
    .select("size_label, categories(key), brands(name), item_measurements(value_cm, measure_definitions(key))")
    .eq("id", itemId)
    .single();
  if (!item) return null;
  const guides = await loadSizeGuides(supabase);
  const measures: Record<string, number> = {};
  for (const m of item.item_measurements ?? []) if (m.measure_definitions?.key) measures[m.measure_definitions.key] = Number(m.value_cm);
  const sized = measuredSize(guides, { categoryKey: item.categories?.key, brand: item.brands?.name, sizeLabel: suit ? null : item.size_label }, measures);
  if (!sized?.autoFill || !sized.proposed || sized.proposed === item.size_label) return null;
  const { error } = await supabase.from("items").update({ size_label: sized.proposed }).eq("id", itemId);
  return error ? null : sized.proposed;
}

/**
 * Choisit la catégorie d'un article depuis la page des mesures, pour savoir
 * quoi mesurer. Renvoie les mesures à saisir pour cette catégorie.
 */
export async function setItemCategory(
  itemId: string,
  key: string,
): Promise<{ error?: string; category?: string; fields?: { key: string; label: string }[] }> {
  const supabase = await createClient();
  const accountId = await getCurrentAccountId();
  if (!supabase || !accountId) return { error: "Base de données non branchée." };
  const cat = resolveCategory(key);
  if (!cat) return { error: "Catégorie inconnue." };
  const categoryId = await ensureCategory(supabase, accountId, key);
  if (!categoryId) return { error: "Catégorie non enregistrée, réessayez." };
  const { error } = await supabase.from("items").update({ category_id: categoryId }).eq("id", itemId);
  if (error) return { error: "Catégorie non enregistrée, réessayez." };
  return { category: cat.path, fields: cat.measures.map((m) => ({ key: m, label: MEASURE_LABELS[m] })) };
}
