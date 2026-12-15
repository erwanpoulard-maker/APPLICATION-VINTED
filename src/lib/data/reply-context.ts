import "server-only";

import { createClient } from "@/lib/supabase/server";
import { getItemByCode } from "./queries";
import { fillReplies } from "./item-replies";
import { getSimilarItems } from "./publishing";
import { getMinMarginCents } from "./pricing-settings";
import { similarMessage } from "@/lib/domain/similar";
import { STOCK_VIEWS } from "@/lib/domain/stages";
import type { ItemStatus } from "@/lib/domain/status";
import type { PickableItem } from "@/lib/domain/buyer-message";
import type { ReplyContext } from "@/lib/domain/reply-context";

/** Tout ce qu'il faut pour répondre à un acheteur sur cet article, déjà rempli. */
export async function loadReplyContext(code: string): Promise<ReplyContext | null> {
  const data = await getItemByCode(code);
  if (!data?.item) return null;
  const { item } = data;
  const [similar, minMargin] = await Promise.all([getSimilarItems(item.id), getMinMarginCents()]);
  const replies = await fillReplies(data, similarMessage(similar));
  return {
    itemId: item.id,
    code: item.code,
    title: item.title,
    levels: item.current_price_cents
      ? { listed: item.current_price_cents, target: item.target_price_cents ?? null, floor: item.floor_price_cents ?? null, purchase: item.purchase_price_cents, minMargin }
      : null,
    replies: replies.map(({ key, label, text }) => ({ key, label, text })),
  };
}

const ON_SALE = STOCK_VIEWS.find((v) => v.id === "vente")!.statuses as ItemStatus[];
const CREATION = STOCK_VIEWS.find((v) => v.id === "creation")!.statuses as ItemStatus[];

/** Articles qu'un acheteur peut avoir vus : en vente d'abord, puis vendus récemment (litiges), puis en création. */
export async function listItemsForReplies(): Promise<(PickableItem & { online: boolean; vintedId: string | null })[]> {
  const supabase = await createClient();
  if (!supabase) return [];
  const { data } = await supabase
    .from("items")
    .select("code, title, size_label, status, brands(name), listings(external_url, ended_at)")
    .is("deleted_at", null)
    .in("status", [...ON_SALE, "vendu", "expedie", ...CREATION])
    .order("item_number", { ascending: false })
    .limit(800);
  const rank = (s: ItemStatus) => (ON_SALE.includes(s) ? 0 : s === "vendu" || s === "expedie" ? 1 : 2);
  return (data ?? [])
    .map((r) => ({ code: r.code, title: r.title, brand: r.brands?.name ?? null, size: r.size_label, online: ON_SALE.includes(r.status), status: r.status, vintedId: vintedIdOf(r.listings) }))
    .sort((a, b) => rank(a.status) - rank(b.status))
    .map((r) => ({ code: r.code, title: r.title, brand: r.brand, size: r.size, online: r.online, vintedId: r.vintedId }));
}

/** Numéro de l'annonce Vinted (…/items/1234567-pull…), pour reconnaître l'article d'une conversation. */
function vintedIdOf(listings: { external_url: string | null; ended_at: string | null }[] | null): string | null {
  const urls = (listings ?? []).filter((l) => l.external_url).sort((a, b) => Number(!!a.ended_at) - Number(!!b.ended_at));
  for (const l of urls) {
    const m = l.external_url!.match(/\/items\/(\d+)/);
    if (m) return m[1];
  }
  return null;
}
