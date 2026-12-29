import "server-only";

import { lesNumeros } from "@/lib/data/numeros";
import { createClient } from "@/lib/supabase/server";
import type { PurchaseRow, SaleRow } from "@/lib/domain/books";

/**
 * Lectures pour l'argent : ventes, mises en ligne, registre des achats. Tant que
 * ajout-argent.sql n'est pas passé, le livre des recettes marche sans nom d'acheteur.
 */

function yearBounds(year: number) {
  // Bornes larges en UTC ; le tri par mois se fait ensuite à l'heure de Paris.
  return { from: new Date(Date.UTC(year - 1, 11, 31, 22)).toISOString(), to: new Date(Date.UTC(year, 11, 31, 23)).toISOString() };
}

export async function listSales(year: number): Promise<{ rows: SaleRow[]; withBuyer: boolean } | null> {
  const supabase = await createClient();
  if (!supabase) return null;
  const { from, to } = yearBounds(year);
  const full = await supabase
    .from("sales")
    .select("item_id, sold_at, sale_price_cents, buyer_name, payment_method, items(code, title, purchase_price_cents)")
    .gte("sold_at", from)
    .lt("sold_at", to)
    .order("sold_at", { ascending: false })
    .limit(5000);
  let withBuyer = true;
  let data: { item_id: string; sold_at: string; sale_price_cents: number; buyer_name?: string | null; payment_method?: string; items: { code: string; title: string | null; purchase_price_cents: number | null } | null }[] | null = full.data;
  if (full.error) {
    withBuyer = false;
    const basic = await supabase
      .from("sales")
      .select("item_id, sold_at, sale_price_cents, items(code, title, purchase_price_cents)")
      .gte("sold_at", from)
      .lt("sold_at", to)
      .order("sold_at", { ascending: false })
      .limit(5000);
    if (basic.error) throw basic.error;
    data = basic.data;
  }
  const { par } = await lesNumeros();
  const rows = (data ?? []).filter((s) => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris", year: "numeric" }).format(new Date(s.sold_at)) === String(year));
  return {
    rows: rows.map((s) => ({
      itemId: s.item_id,
      soldAt: s.sold_at,
      code: s.items?.code ?? "?",
      numero: par.get(s.item_id) ?? null,
      title: s.items?.title ?? null,
      buyer: s.buyer_name ?? null,
      payment: s.payment_method ?? "Vinted",
      amountCents: s.sale_price_cents,
      purchaseCents: s.items?.purchase_price_cents ?? null,
    })),
    withBuyer,
  };
}

/** Les dernières ventes, quelle que soit l'année. */
export async function dernieresVentes(combien: number): Promise<SaleRow[]> {
  const supabase = await createClient();
  if (!supabase) return [];
  const [{ data }, { par }] = await Promise.all([
    supabase.from("sales").select("item_id, sold_at, sale_price_cents, items(code, title, purchase_price_cents)").order("sold_at", { ascending: false }).limit(combien),
    lesNumeros(),
  ]);
  return (data ?? []).map((s) => ({
    itemId: s.item_id,
    soldAt: s.sold_at,
    code: s.items?.code ?? "?",
    numero: par.get(s.item_id) ?? null,
    title: s.items?.title ?? null,
    buyer: null,
    payment: "Vinted",
    amountCents: s.sale_price_cents,
    purchaseCents: s.items?.purchase_price_cents ?? null,
  }));
}

/** Registre des achats : chaque lot (coût total), plus les articles achetés seuls. */
export async function listPurchases(year: number): Promise<PurchaseRow[]> {
  const supabase = await createClient();
  if (!supabase) return [];
  const y = String(year);
  const itemQuery = (cols: string) => supabase.from("items").select(cols).is("deleted_at", null).not("purchase_price_cents", "is", null).limit(5000);
  const [lots, withLot, { par }] = await Promise.all([
    supabase.from("supplier_lots").select("id, code, supplier, bought_at, total_cost_cents, created_at"),
    itemQuery("id, code, title, purchase_date, purchase_price_cents, purchase_source, created_at, lot_id"),
    lesNumeros(),
  ]);
  // Base pas encore à jour : pas de colonne lot_id, on lit sans.
  const items = withLot.error ? await itemQuery("id, code, title, purchase_date, purchase_price_cents, purchase_source, created_at") : withLot;
  const lotRows = lots.error ? [] : (lots.data ?? []);
  const costedLots = new Set(lotRows.filter((l) => l.total_cost_cents != null).map((l) => l.id));
  const out: PurchaseRow[] = [];
  for (const l of lotRows) {
    const date = l.bought_at ?? l.created_at.slice(0, 10);
    if (l.total_cost_cents != null && date.startsWith(y)) out.push({ date, reference: l.code, label: "Lot fournisseur", supplier: l.supplier, amountCents: l.total_cost_cents });
  }
  type ItemRow = { id: string; code: string; title: string | null; purchase_date: string | null; purchase_price_cents: number | null; purchase_source: string | null; created_at: string; lot_id?: string | null };
  for (const i of (items.error ? [] : (items.data ?? [])) as unknown as ItemRow[]) {
    if (i.lot_id && costedLots.has(i.lot_id)) continue; // déjà compté dans le lot
    const date = i.purchase_date ?? i.created_at.slice(0, 10);
    if (date.startsWith(y)) out.push({ date, numero: par.get(i.id), reference: i.code, label: i.title ?? "Article", supplier: i.purchase_source, amountCents: i.purchase_price_cents });
  }
  return out.sort((a, b) => (b.date ?? "").localeCompare(a.date ?? ""));
}

/** Depuis quand chaque article est en ligne : sa mise en vente encore ouverte, par identifiant d'article. */
export async function misesEnLigne(): Promise<Map<string, string>> {
  const supabase = await createClient();
  if (!supabase) return new Map();
  const { data } = await supabase.from("listings").select("item_id, listed_at").is("ended_at", null).order("listed_at").limit(5000);
  return new Map((data ?? []).map((l) => [l.item_id, l.listed_at]));
}
