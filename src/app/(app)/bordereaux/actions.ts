"use server";

import { revalidatePath } from "next/cache";
import { lesNumeros } from "@/lib/data/numeros";
import { createClient } from "@/lib/supabase/server";
import { moveItem } from "../articles/status-actions";

const norm = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

const trouve = async (it: { id: string; title: string | null }) => ({ id: it.id, title: it.title, numero: (await lesNumeros()).par.get(it.id) ?? null });

/**
 * Retrouve l'article d'une vente Vinted : d'abord par le numéro de l'annonce
 * (si Vendia le connaît), sinon par le titre, que Vendia a lui-même écrit.
 * Une seule réponse sûre, sinon rien : on ne devine pas.
 */
export async function findSaleItem(vintedId: string, title: string): Promise<{ id: string; title: string | null; numero: string | null } | null> {
  const supabase = await createClient();
  if (!supabase) return null;
  if (/^\d{1,20}$/.test(vintedId)) {
    const { data } = await supabase.from("listings").select("item_id, items(id, title, deleted_at)").ilike("external_url", `%/items/${vintedId}%`).limit(1);
    const it = data?.[0]?.items as { id: string; title: string | null; deleted_at: string | null } | null | undefined;
    if (it && !it.deleted_at) return trouve(it);
  }
  const want = norm(title);
  if (want.length < 6) return null;
  const { data: items } = await supabase.from("items").select("id, title, status").is("deleted_at", null).not("title", "is", null).limit(2000);
  const same = (items ?? []).filter((i) => norm(i.title ?? "") === want);
  const close = same.length ? same : (items ?? []).filter((i) => {
    const t = norm(i.title ?? "");
    return t.length >= 15 && want.length >= 15 && (t.startsWith(want) || want.startsWith(t));
  });
  if (close.length !== 1) return null;
  const it = close[0];
  if (/^\d{1,20}$/.test(vintedId)) {
    // Vendia retient le numéro de l'annonce pour la prochaine fois.
    await supabase.from("listings").update({ external_url: `https://www.vinted.fr/items/${vintedId}` }).eq("item_id", it.id).is("external_url", null);
  }
  return trouve(it);
}

/** Un bordereau existe : la vente est faite. L'article passe en « vendu » s'il ne l'est pas déjà. */
export async function markSoldFromLabel(itemId: string): Promise<void> {
  const supabase = await createClient();
  if (!supabase) return;
  const { data } = await supabase.from("items").select("status").eq("id", itemId).single();
  if (!data || ["vendu", "expedie", "termine"].includes(data.status)) return;
  await moveItem(itemId, "vendu");
  revalidatePath("/", "layout");
}
