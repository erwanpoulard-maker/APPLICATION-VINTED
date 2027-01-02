"use server";

import { redirect } from "next/navigation";
import { sizeFromMeasures } from "../mesures/actions";
import { createClient, getCurrentAccountId } from "@/lib/supabase/server";
import type { TablesInsert } from "@/lib/supabase/database.types";
import { parseEurosToCents } from "@/lib/money";
import { CONDITION_LABELS, type ItemCondition } from "@/lib/domain/status";
import { ensureCategory } from "@/lib/catalog/ensure";
import { MEASURE_LABELS, resolveCategory, type MeasureKey } from "@/lib/catalog/vinted";
import { normaliserNumero } from "@/lib/domain/numero";
import { colonneAbsente } from "@/lib/supabase/colonnes";

export interface FormState {
  error?: string;
}

type Fiche = Omit<TablesInsert<"items">, "account_id">;

/**
 * Crée ou met à jour un article depuis la fiche.
 * L'identifiant (A-0001…) est attribué par la base ; le numéro (« 1.15 ») est celui que la personne tape.
 * Catégorie : clé du catalogue Vinted, créée dans le compte au premier usage.
 */
export async function saveItem(_prev: FormState, formData: FormData): Promise<FormState> {
  const supabase = await createClient();
  const accountId = await getCurrentAccountId();
  if (!supabase || !accountId) return { error: "La base de données n’est pas encore branchée." };

  const text = (key: string) => {
    const v = formData.get(key);
    // Les navigateurs envoient les retours à la ligne en \r\n.
    return typeof v === "string" && v.trim() !== "" ? v.replace(/\r\n?/g, "\n").trim() : null;
  };
  const itemId = text("item_id");

  const categoryKey = text("category_key");
  const category = resolveCategory(categoryKey);
  const title = text("title") ?? (category ? category.labels.at(-1)! : null);
  if (!title && !itemId) return { error: "Choisissez au moins une catégorie ou donnez un titre court." };

  const priceRaw = text("price");
  const price = priceRaw ? parseEurosToCents(priceRaw) : null;
  if (priceRaw && price == null) return { error: `Prix illisible : « ${priceRaw} »` };
  const purchaseRaw = text("purchase_price");
  const purchase = purchaseRaw ? parseEurosToCents(purchaseRaw) : null;
  if (purchaseRaw && purchase == null) return { error: `Prix d’achat illisible : « ${purchaseRaw} »` };
  const targetRaw = text("target_price");
  const target = targetRaw ? parseEurosToCents(targetRaw) : null;
  if (targetRaw && target == null) return { error: `Prix visé illisible : « ${targetRaw} »` };
  const floorRaw = text("floor_price");
  const floor = floorRaw ? parseEurosToCents(floorRaw) : null;
  if (floorRaw && floor == null) return { error: `Prix plancher illisible : « ${floorRaw} »` };

  const conditionRaw = text("condition");
  const condition = conditionRaw && conditionRaw in CONDITION_LABELS ? (conditionRaw as ItemCondition) : null;

  // Mesures en cm : « 52 », « 52,5 ».
  const measures: { key: MeasureKey; value: number }[] = [];
  for (const key of Object.keys(MEASURE_LABELS) as MeasureKey[]) {
    const raw = text(`measure_${key}`);
    if (!raw) continue;
    const value = Number(raw.replace(",", ".").replace(/\s*cm$/i, ""));
    if (!Number.isFinite(value) || value <= 0 || value > 500) return { error: `Mesure illisible (${MEASURE_LABELS[key]}) : « ${raw} »` };
    measures.push({ key, value: Math.round(value * 10) / 10 });
  }

  let brandId: string | null = null;
  const brandName = text("brand");
  if (brandName) {
    const { data: brand, error } = await supabase
      .from("brands")
      .upsert({ account_id: accountId, name: brandName, normalized: brandName.toLowerCase() }, { onConflict: "account_id,normalized" })
      .select("id")
      .single();
    if (error) return { error: "Impossible d’enregistrer la marque." };
    brandId = brand.id;
  }

  const categoryId = categoryKey ? await ensureCategory(supabase, accountId, categoryKey) : null;
  if (categoryKey && !categoryId) return { error: "Catégorie non enregistrée, réessayez." };

  const fields = {
    title,
    brand_id: brandId,
    category_id: categoryId,
    size_label: text("size"),
    color: text("color"),
    material: text("material"),
    condition,
    purchase_price_cents: purchase,
    notes: text("notes"),
    presentation: text("presentation"),
    // Description non retouchée : on ne la fige pas, elle suivra la fiche et le modèle.
    description: formData.get("description_is_auto") === "1" ? null : text("description"),
  };
  const priceLevels = { target_price_cents: target, floor_price_cents: floor };
  // Fiche affichée sans la case « N° » : le numéro déjà noté n'est pas touché.
  const numero = formData.has("numero") ? { numero: normaliserNumero(text("numero")) } : {};
  // Base pas encore mise à jour (numéro, trois prix) : on enregistre tout ce qu'elle sait garder.
  const essais: Fiche[] = [{ ...fields, ...priceLevels, ...numero }, { ...fields, ...priceLevels }, fields];

  let id = itemId;
  let code: string;
  let previousPrice: number | null = null;
  if (itemId) {
    const { data: before } = await supabase.from("items").select("current_price_cents").eq("id", itemId).single();
    previousPrice = before?.current_price_cents ?? null;
    const save = (values: Fiche) => supabase.from("items").update(values).eq("id", itemId).select("code").single();
    let { data, error } = await save(essais[0]);
    if (colonneAbsente(error)) ({ data, error } = await save(essais[1]));
    if (colonneAbsente(error)) ({ data, error } = await save(essais[2]));
    if (error || !data) return { error: "Les modifications n’ont pas pu être enregistrées. Réessayez." };
    code = data.code;
  } else {
    const create = (values: Fiche) => supabase.from("items").insert({ account_id: accountId, ...values }).select("id, code").single();
    let { data, error } = await create(essais[0]);
    if (colonneAbsente(error)) ({ data, error } = await create(essais[1]));
    if (colonneAbsente(error)) ({ data, error } = await create(essais[2]));
    if (error || !data) return { error: "L’article n’a pas pu être créé. Réessayez." };
    id = data.id;
    code = data.code;
    if (purchase != null) await supabase.from("price_history").insert({ item_id: data.id, price_cents: purchase, kind: "achat" });
  }
  if (!id) return { error: "Article introuvable." };

  // Il vient de relire et d'enregistrer sa fiche : ses photos sont validées, on ne lui redemande pas « c'est bon comme ça ».
  await supabase.from("items").update({ photos_complete: true }).eq("id", id);

  // Prix : chaque changement entre dans l'historique (le prix courant suit).
  if (price != null && price !== previousPrice) {
    await supabase.from("price_history").insert({ item_id: id, price_cents: price, kind: previousPrice == null ? "estimation" : price < previousPrice ? "baisse" : "hausse" });
  }

  // Mesures : remplacées par celles saisies (seulement celles de la catégorie).
  await supabase.from("item_measurements").delete().eq("item_id", id);
  if (categoryId && measures.length) {
    const { data: defs } = await supabase.from("measure_definitions").select("id, key").eq("category_id", categoryId);
    const byKey = new Map((defs ?? []).map((d) => [d.key, d.id]));
    const rows = measures.flatMap((m) => (byKey.has(m.key) ? [{ item_id: id, measure_definition_id: byKey.get(m.key)!, value_cm: m.value }] : []));
    if (rows.length) {
      const { error } = await supabase.from("item_measurements").insert(rows);
      if (error) return { error: "Mesures non enregistrées, réessayez." };
    }
  }

  // Jean sans taille : elle se déduit des mesures saisies (barème en base).
  if (!text("size") && measures.length) await sizeFromMeasures(id).catch(() => null);

  // Défauts : un par ligne.
  const defects = (text("defects") ?? "")
    .split("\n")
    .map((d) => d.trim())
    .filter(Boolean);
  await supabase.from("item_defects").delete().eq("item_id", id);
  if (defects.length) await supabase.from("item_defects").insert(defects.map((description) => ({ item_id: id, description })));

  // « Enregistrer et passer au suivant » : on enchaîne sur la fiche suivante.
  const next = text("suivant");
  if (next && /^[A-Za-z0-9-]+$/.test(next)) redirect(`/articles/${encodeURIComponent(next)}/modifier`);

  // Retour vers la liste (article ouvert dans le panneau) si on venait de là.
  const back = text("retour");
  redirect(back && /^\/articles(?=[/?]|$)/.test(back) ? back : `/articles/${code}`);
}
