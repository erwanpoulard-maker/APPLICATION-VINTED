"use server";

import { createClient } from "@/lib/supabase/server";
import { fraisHabituels } from "@/lib/data/frais";
import { beneficeNet } from "@/lib/domain/benefice";
import { ITEM_STATUSES, type ItemStatus } from "@/lib/domain/status";

/**
 * Fait passer un article à l'étape choisie (clic « Mis en vente », « Vendu »,
 * « Expédié » ou retour en arrière). Tient à jour la mise en ligne (pour les
 * rappels de prix) et la vente (prix de vente, frais habituels), sans jamais
 * toucher à Vinted. `reste` : le bénéfice net d'une vente qui vient d'être notée.
 */
export async function moveItem(itemId: string, to: ItemStatus, salePriceCents?: number | null): Promise<{ error?: string; reste?: number | null }> {
  if (!ITEM_STATUSES.includes(to)) return { error: "Étape inconnue." };
  const supabase = await createClient();
  if (!supabase) return { error: "Base de données non branchée." };

  const { data: item } = await supabase.from("items").select("id, status, current_price_cents, purchase_price_cents").eq("id", itemId).single();
  if (!item) return { error: "Article introuvable." };
  if (item.status === to) return {};
  const now = new Date().toISOString();

  const { error } = await supabase.from("items").update({ status: to }).eq("id", itemId);
  if (error) return { error: "Étape non enregistrée, réessayez." };

  const openListing = async () => {
    const { data } = await supabase.from("listings").select("id").eq("item_id", itemId).is("ended_at", null).limit(1);
    if (!data?.length) await supabase.from("listings").insert({ item_id: itemId, listed_at: now, listed_price_cents: item.current_price_cents });
  };
  const closeListing = (reason: "vendu" | "retire") =>
    supabase.from("listings").update({ ended_at: now, end_reason: reason }).eq("item_id", itemId).is("ended_at", null);

  if (to === "publie") {
    // Annulation d'une vente : la vente est oubliée, l'article est de nouveau en ligne.
    if (item.status === "vendu" || item.status === "expedie") await supabase.from("sales").delete().eq("item_id", itemId);
    await openListing();
  } else if (to === "vendu" && item.status !== "expedie") {
    await closeListing("vendu");
    const price = salePriceCents ?? item.current_price_cents;
    if (price != null) {
      const saleCents = Math.max(0, Math.round(price));
      const feesCents = await fraisHabituels();
      const { error: venteErreur } = await supabase.from("sales").upsert({ item_id: itemId, sold_at: now, sale_price_cents: saleCents, fees_cents: feesCents }, { onConflict: "item_id" });
      if (!venteErreur) return { reste: beneficeNet({ saleCents, purchaseCents: item.purchase_price_cents, feesCents }) };
    }
  } else if (["brouillon", "photos_a_valider", "pret"].includes(to)) {
    await closeListing("retire");
  }
  return {};
}
