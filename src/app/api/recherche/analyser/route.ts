import { estimateResale } from "@/lib/sourcing/agents";
import { countPending, pendingProducts, saveEstimates } from "@/lib/sourcing/store";
import { handle } from "../_auth";

/**
 * Agent « estimateur Vinted » sur un paquet de produits pas encore analysés
 * (ou sur ceux demandés). La page rappelle cette route tant qu'il en reste.
 */
export const maxDuration = 300;

const BATCH = 12;

export async function POST(request: Request) {
  return handle(async () => {
    const body = (await request.json().catch(() => null)) as { ids?: unknown } | null;
    const ids = Array.isArray(body?.ids) ? body.ids.filter((x): x is string => typeof x === "string" && /^[0-9a-f-]{36}$/i.test(x)).slice(0, BATCH) : undefined;
    const rows = await pendingProducts(BATCH, ids);
    if (rows.length) {
      const estimates = await estimateResale(rows.map((r) => ({
          title: r.title,
          priceEur: r.temu_price_cents != null ? r.temu_price_cents / 100 : null,
          sales: r.temu_sales,
          rating: r.temu_rating,
          reviews: r.temu_reviews,
          specs: r.temu_specs,
        })));
      await saveEstimates(rows, estimates);
    }
    return { done: rows.length, remaining: ids ? 0 : await countPending() };
  });
}
