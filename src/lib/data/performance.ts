import "server-only";

import { createClient } from "@/lib/supabase/server";
import { analyzeListing, VERDICT_ORDER, type Performance, type SoldRow, type StockRow } from "@/lib/domain/performance";
import { STOCK_VIEWS } from "@/lib/domain/stages";
import type { ItemStatus } from "@/lib/domain/status";
import { signPhotoPaths } from "./queries";

/**
 * Lectures pour la page Performance : annonces en vente avec leurs vues et
 * favoris (recopiés à la main depuis Vinted), et bilan des ventes.
 */

const ON_SALE = STOCK_VIEWS.find((v) => v.id === "vente")!.statuses as ItemStatus[];
const CREATION = STOCK_VIEWS.find((v) => v.id === "creation")!.statuses as ItemStatus[];

type ListingRow = {
  id: string;
  listed_at: string;
  ended_at: string | null;
  listing_snapshots: { captured_at: string; views: number | null; favorites: number | null }[] | null;
};

const openListing = (ls: ListingRow[] | null | undefined) =>
  [...(ls ?? [])].filter((l) => !l.ended_at).sort((a, b) => b.listed_at.localeCompare(a.listed_at))[0] ?? null;
const firstListedAt = (ls: { listed_at: string }[] | null | undefined) =>
  (ls ?? []).map((l) => l.listed_at).sort()[0] ?? null;

export interface PerformanceRow extends Performance {
  id: string;
  code: string;
  title: string | null;
  brand: string | null;
  priceCents: number | null;
  thumbUrl: string | null;
  listingId: string | null;
  /** Relevé déjà fait aujourd'hui. */
  todayDone: boolean;
}

export function todayParis(nowMs: number) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(nowMs));
}

export async function listPerformance(nowMs: number): Promise<PerformanceRow[] | null> {
  const supabase = await createClient();
  if (!supabase) return null;
  const { data, error } = await supabase
    .from("items")
    .select(
      "id, code, title, current_price_cents, brands(name), main_photo:photos!items_main_photo_fk(thumb_path), listings(id, listed_at, ended_at, listing_snapshots(captured_at, views, favorites))",
    )
    .is("deleted_at", null)
    .in("status", ON_SALE)
    .order("item_number")
    .limit(500);
  if (error) throw error;
  const signed = await signPhotoPaths(supabase, (data ?? []).map((r) => r.main_photo?.thumb_path ?? null));
  const today = todayParis(nowMs);
  const rows = (data ?? []).map((r) => {
    const listing = openListing(r.listings as ListingRow[]);
    const snapshots = (listing?.listing_snapshots ?? []).map((s) => ({ date: s.captured_at, views: s.views, favorites: s.favorites }));
    return {
      id: r.id,
      code: r.code,
      title: r.title,
      brand: r.brands?.name ?? null,
      priceCents: r.current_price_cents,
      thumbUrl: r.main_photo?.thumb_path ? (signed.get(r.main_photo.thumb_path) ?? null) : null,
      listingId: listing?.id ?? null,
      todayDone: snapshots.some((s) => s.date === today),
      ...analyzeListing({ listedAt: listing?.listed_at ?? null, snapshots, nowMs }),
    };
  });
  return rows.sort((a, b) => VERDICT_ORDER.indexOf(a.verdict.kind) - VERDICT_ORDER.indexOf(b.verdict.kind) || (b.daysOnline ?? 0) - (a.daysOnline ?? 0));
}

/** Ventes (toutes années) et stock, pour le bilan par catégorie et par marque. */
export async function listSalesReport(): Promise<{ sold: SoldRow[]; stock: StockRow[]; onSale: StockRow[] } | null> {
  const supabase = await createClient();
  if (!supabase) return null;
  const [salesRes, stockRes] = await Promise.all([
    supabase
      .from("sales")
      .select("sold_at, sale_price_cents, fees_cents, shipping_cents, items(deleted_at, purchase_price_cents, brands(name), categories(name), listings(listed_at))")
      .order("sold_at", { ascending: false })
      .limit(5000),
    supabase
      .from("items")
      .select("status, purchase_price_cents, brands(name), categories(name), listings(listed_at, ended_at)")
      .is("deleted_at", null)
      .in("status", [...ON_SALE, ...CREATION])
      .limit(5000),
  ]);
  if (salesRes.error) throw salesRes.error;
  if (stockRes.error) throw stockRes.error;
  const sold: SoldRow[] = (salesRes.data ?? [])
    .filter((s) => s.items && !s.items.deleted_at)
    .map((s) => ({
      category: s.items?.categories?.name ?? null,
      brand: s.items?.brands?.name ?? null,
      saleCents: s.sale_price_cents,
      purchaseCents: s.items?.purchase_price_cents ?? null,
      feesCents: s.fees_cents,
      shippingCents: s.shipping_cents,
      listedAt: firstListedAt(s.items?.listings),
      soldAt: s.sold_at,
    }));
  const toStock = (i: NonNullable<typeof stockRes.data>[number]): StockRow => ({
    category: i.categories?.name ?? null,
    brand: i.brands?.name ?? null,
    purchaseCents: i.purchase_price_cents,
    listedAt: openListing(i.listings as ListingRow[])?.listed_at ?? null,
  });
  const stock = (stockRes.data ?? []).map(toStock);
  const onSale = (stockRes.data ?? []).filter((i) => ON_SALE.includes(i.status)).map(toStock);
  return { sold, stock, onSale };
}
