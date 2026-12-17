"use server";

import { refresh } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { todayParis } from "@/lib/data/performance";

export interface StatEntry {
  itemId: string;
  listingId: string | null;
  views: number | null;
  favorites: number | null;
}

/**
 * Enregistre les vues et favoris recopiés depuis Vinted, un relevé par jour et
 * par annonce (un deuxième relevé le même jour remplace le premier). Rien
 * n'est lu ni envoyé sur Vinted.
 */
export async function saveStats(entries: StatEntry[]): Promise<{ error?: string; saved?: number }> {
  const supabase = await createClient();
  if (!supabase) return { error: "Base de données non branchée." };
  const today = todayParis(Date.now());
  const rows: { listing_id: string; captured_at: string; views: number | null; favorites: number | null }[] = [];
  for (const e of entries) {
    if (e.views == null && e.favorites == null) continue;
    if ((e.views != null && (e.views < 0 || e.views > 9_999_999)) || (e.favorites != null && (e.favorites < 0 || e.favorites > 9_999_999))) continue;
    let listingId = e.listingId;
    if (!listingId) {
      // Article marqué « en vente » avant que Vendia note la date : on la note aujourd'hui.
      const { data: item } = await supabase.from("items").select("current_price_cents").eq("id", e.itemId).single();
      const { data, error } = await supabase
        .from("listings")
        .insert({ item_id: e.itemId, listed_at: new Date().toISOString(), listed_price_cents: item?.current_price_cents ?? null })
        .select("id")
        .single();
      if (error || !data) return { error: "Chiffres non enregistrés, réessayez." };
      listingId = data.id;
    }
    rows.push({ listing_id: listingId, captured_at: today, views: e.views, favorites: e.favorites });
  }
  if (!rows.length) return { saved: 0 };
  const { error } = await supabase.from("listing_snapshots").upsert(rows, { onConflict: "listing_id,captured_at" });
  if (error) return { error: "Chiffres non enregistrés, réessayez." };
  refresh();
  return { saved: rows.length };
}
