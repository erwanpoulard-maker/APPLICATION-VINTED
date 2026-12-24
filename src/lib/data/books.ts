import "server-only";

import { createClient } from "@/lib/supabase/server";
import { lotStats, type PurchaseRow, type SaleRow } from "@/lib/domain/books";

/**
 * Lectures pour l'argent : lots fournisseur, livre des recettes, registre des
 * achats, articles à expédier. Tant que ajout-argent.sql n'est pas passé, les
 * lots sont vides et le livre des recettes marche sans nom d'acheteur.
 */

export async function listLots() {
  const supabase = await createClient();
  if (!supabase) return { lots: [], dbReady: false };
  const { data, error } = await supabase
    .from("supplier_lots")
    .select("id, code, supplier, bought_at, total_cost_cents, notes, items(id, code, title, status, purchase_price_cents, deleted_at, sales(sale_price_cents, fees_cents, shipping_cents))")
    .order("bought_at", { ascending: false, nullsFirst: false })
    .order("created_at", { ascending: false });
  if (error) return { lots: [], dbReady: false };
  const lots = (data ?? []).map((l) => {
    const items = (l.items ?? []).filter((i) => !i.deleted_at).sort((a, b) => a.code.localeCompare(b.code));
    const vente = (i: (typeof items)[number]) => (Array.isArray(i.sales) ? i.sales[0] : i.sales) ?? null;
    const sale = (i: (typeof items)[number]) => vente(i)?.sale_price_cents ?? null;
    const fees = (i: (typeof items)[number]) => (vente(i)?.fees_cents ?? 0) + (vente(i)?.shipping_cents ?? 0);
    return {
      ...l,
      items: items.map((i) => ({ id: i.id, code: i.code, title: i.title, status: i.status, purchaseCents: i.purchase_price_cents, saleCents: sale(i) })),
      stats: lotStats(l.total_cost_cents, items.map((i) => ({ status: i.status, purchaseCents: i.purchase_price_cents, saleCents: sale(i), feesCents: fees(i) }))),
    };
  });
  return { lots, dbReady: true };
}

export type LotWithStats = Awaited<ReturnType<typeof listLots>>["lots"][number];

function yearBounds(year: number) {
  // Bornes larges en UTC ; le tri par mois se fait ensuite à l'heure de Paris.
  return { from: new Date(Date.UTC(year - 1, 11, 31, 22)).toISOString(), to: new Date(Date.UTC(year, 11, 31, 23)).toISOString() };
}

export async function listSales(year: number): Promise<{ rows: SaleRow[]; itemIds: string[]; withBuyer: boolean } | null> {
  const supabase = await createClient();
  if (!supabase) return null;
  const { from, to } = yearBounds(year);
  const full = await supabase
    .from("sales")
    .select("item_id, sold_at, sale_price_cents, fees_cents, shipping_cents, buyer_name, payment_method, items(code, title, purchase_price_cents)")
    .gte("sold_at", from)
    .lt("sold_at", to)
    .order("sold_at", { ascending: false })
    .limit(5000);
  let withBuyer = true;
  let data: { item_id: string; sold_at: string; sale_price_cents: number; fees_cents: number; shipping_cents: number; buyer_name?: string | null; payment_method?: string; items: { code: string; title: string | null; purchase_price_cents: number | null } | null }[] | null = full.data;
  if (full.error) {
    withBuyer = false;
    const basic = await supabase
      .from("sales")
      .select("item_id, sold_at, sale_price_cents, fees_cents, shipping_cents, items(code, title, purchase_price_cents)")
      .gte("sold_at", from)
      .lt("sold_at", to)
      .order("sold_at", { ascending: false })
      .limit(5000);
    if (basic.error) throw basic.error;
    data = basic.data;
  }
  const rows = (data ?? []).filter((s) => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris", year: "numeric" }).format(new Date(s.sold_at)) === String(year));
  return {
    rows: rows.map((s) => ({
      soldAt: s.sold_at,
      code: s.items?.code ?? "?",
      title: s.items?.title ?? null,
      buyer: s.buyer_name ?? null,
      payment: s.payment_method ?? "Vinted",
      amountCents: s.sale_price_cents,
      purchaseCents: s.items?.purchase_price_cents ?? null,
      feesCents: s.fees_cents,
      shippingCents: s.shipping_cents,
    })),
    itemIds: rows.map((s) => s.item_id),
    withBuyer,
  };
}

/** Registre des achats : chaque lot (coût total), plus les articles achetés seuls. */
export async function listPurchases(year: number): Promise<PurchaseRow[]> {
  const supabase = await createClient();
  if (!supabase) return [];
  const y = String(year);
  const itemQuery = (cols: string) => supabase.from("items").select(cols).is("deleted_at", null).not("purchase_price_cents", "is", null).limit(5000);
  const [lots, withLot] = await Promise.all([
    supabase.from("supplier_lots").select("id, code, supplier, bought_at, total_cost_cents, created_at"),
    itemQuery("code, title, purchase_date, purchase_price_cents, purchase_source, created_at, lot_id"),
  ]);
  // Base pas encore à jour : pas de colonne lot_id, on lit sans.
  const items = withLot.error ? await itemQuery("code, title, purchase_date, purchase_price_cents, purchase_source, created_at") : withLot;
  const lotRows = lots.error ? [] : (lots.data ?? []);
  const costedLots = new Set(lotRows.filter((l) => l.total_cost_cents != null).map((l) => l.id));
  const out: PurchaseRow[] = [];
  for (const l of lotRows) {
    const date = l.bought_at ?? l.created_at.slice(0, 10);
    if (l.total_cost_cents != null && date.startsWith(y)) out.push({ date, reference: l.code, label: "Lot fournisseur", supplier: l.supplier, amountCents: l.total_cost_cents });
  }
  type ItemRow = { code: string; title: string | null; purchase_date: string | null; purchase_price_cents: number | null; purchase_source: string | null; created_at: string; lot_id?: string | null };
  for (const i of (items.error ? [] : (items.data ?? [])) as unknown as ItemRow[]) {
    if (i.lot_id && costedLots.has(i.lot_id)) continue; // déjà compté dans le lot
    const date = i.purchase_date ?? i.created_at.slice(0, 10);
    if (date.startsWith(y)) out.push({ date, reference: i.code, label: i.title ?? "Article", supplier: i.purchase_source, amountCents: i.purchase_price_cents });
  }
  return out.sort((a, b) => (b.date ?? "").localeCompare(a.date ?? ""));
}

/** Articles vendus à expédier, pour la fiche de préparation des colis. */
export async function listItemsToShip() {
  const supabase = await createClient();
  if (!supabase) return [];
  const { data } = await supabase
    .from("items")
    .select("id, code, title, size_label, storage_location, sales(sold_at)")
    .is("deleted_at", null)
    .eq("status", "vendu")
    .limit(200);
  return (data ?? [])
    .map((i) => ({ id: i.id, code: i.code, title: i.title, size: i.size_label, bin: i.storage_location, soldAt: (Array.isArray(i.sales) ? i.sales[0] : i.sales)?.sold_at ?? null }))
    .sort((a, b) => (a.soldAt ?? "").localeCompare(b.soldAt ?? ""));
}
