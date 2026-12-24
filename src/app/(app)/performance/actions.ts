"use server";

import { refresh } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { todayParis } from "@/lib/data/performance";
import { cleanCloset, matchCloset, vintedIdOf, type ClosetItem } from "@/lib/domain/closet";
import { stageOf } from "@/lib/domain/stages";

export interface StatEntry {
  itemId: string;
  listingId: string | null;
  views: number | null;
  favorites: number | null;
}

type Supabase = NonNullable<Awaited<ReturnType<typeof createClient>>>;
const FAILED = "Chiffres non enregistrés, réessayez.";

/** Article marqué « en vente » avant que Vendia note la date : on la note maintenant. */
async function openListingFor(supabase: Supabase, itemId: string): Promise<string | null> {
  const { data: item } = await supabase.from("items").select("current_price_cents").eq("id", itemId).single();
  const { data, error } = await supabase
    .from("listings")
    .insert({ item_id: itemId, listed_at: new Date().toISOString(), listed_price_cents: item?.current_price_cents ?? null })
    .select("id")
    .single();
  return error || !data ? null : data.id;
}

/**
 * Enregistre les vues et favoris tapés à la main, un relevé par jour et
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
    const listingId = e.listingId ?? (await openListingFor(supabase, e.itemId));
    if (!listingId) return { error: FAILED };
    rows.push({ listing_id: listingId, captured_at: today, views: e.views, favorites: e.favorites });
  }
  if (!rows.length) return { saved: 0 };
  const { error } = await supabase.from("listing_snapshots").upsert(rows, { onConflict: "listing_id,captured_at" });
  if (error) return { error: FAILED };
  refresh();
  return { saved: rows.length };
}

export interface ClosetResult {
  error?: string;
  /** Annonces dont les chiffres ont été rangés. */
  saved: number;
  /** Articles encore « en création » dans Vendia alors que l'annonce est en ligne. */
  toMark: { itemId: string; code: string; title: string; vintedId: string }[];
}

/**
 * Range les vues et favoris que l'extension a lus sur le dressing Vinted de
 * l'utilisateur. Une annonce est reconnue par son numéro Vinted, sinon par son
 * titre s'il ne désigne qu'un seul article. Le numéro est retenu pour la suite.
 */
export async function fileCloset(raw: ClosetItem[]): Promise<ClosetResult> {
  const none: ClosetResult = { saved: 0, toMark: [] };
  const supabase = await createClient();
  if (!supabase) return { ...none, error: "Base de données non branchée." };
  const closet = cleanCloset(raw, Date.now());
  if (!closet.length) return none;

  const { data, error } = await supabase
    .from("items")
    .select("id, code, title, status, listings(id, listed_at, ended_at, external_url)")
    .is("deleted_at", null)
    .in("status", ["brouillon", "photos_a_valider", "pret", "publie", "reserve", "en_pause"])
    .order("item_number")
    .limit(2000);
  if (error) return { ...none, error: FAILED };
  const items = (data ?? []).map((i) => {
    const open = [...(i.listings ?? [])].filter((l) => !l.ended_at).sort((a, b) => b.listed_at.localeCompare(a.listed_at))[0] ?? null;
    return { id: i.id, code: i.code, title: i.title, onSale: stageOf(i.status) === "vente", listingId: open?.id ?? null, vintedId: vintedIdOf(open?.external_url) };
  });

  const rows: { listing_id: string; captured_at: string; views: number | null; favorites: number | null }[] = [];
  const toMark: ClosetResult["toMark"] = [];
  for (const { item, seen } of matchCloset(items, closet)) {
    if (!item.onSale) {
      // Réservée, masquée… : pas une annonce simplement en ligne, on ne propose rien.
      if (!seen.label) toMark.push({ itemId: item.id, code: item.code, title: item.title ?? "", vintedId: seen.id });
      continue;
    }
    const listingId = item.listingId ?? (await openListingFor(supabase, item.id));
    if (!listingId) return { ...none, error: FAILED };
    if (item.vintedId !== seen.id) {
      const { error: linkError } = await supabase.from("listings").update({ external_url: `https://www.vinted.fr/items/${seen.id}` }).eq("id", listingId);
      if (linkError) return { ...none, error: FAILED };
    }
    rows.push({ listing_id: listingId, captured_at: todayParis(seen.at), views: seen.views, favorites: seen.favorites });
  }
  if (rows.length) {
    const { error: saveError } = await supabase.from("listing_snapshots").upsert(rows, { onConflict: "listing_id,captured_at" });
    if (saveError) return { ...none, error: FAILED };
  }
  return { saved: rows.length, toMark };
}
