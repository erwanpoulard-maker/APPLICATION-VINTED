import { PUSHED, type AlertKind } from "@/lib/stock/evaluate";
import { parseResults } from "@/lib/stock/page";
import { pushToDevices } from "@/lib/stock/push";
import { recordResults, unseenAlerts } from "@/lib/stock/store";
import { stockRoute } from "../_common";

/**
 * Relevés faits par l'extension sur les pages Temu : rangés, puis les alertes nouvelles
 * partent sur le téléphone. L'extension les affiche aussi sur le PC (elles sont renvoyées).
 */
export async function POST(request: Request) {
  return stockRoute(request, async (supabase) => {
    const results = parseResults(await request.json().catch(() => null));
    const alerts = await recordResults(supabase, results);
    const unseen = await unseenAlerts(supabase);
    const pushed = alerts.filter((a) => PUSHED.has(a.kind as AlertKind));
    const url = `${new URL(request.url).origin}/recherche/stock`;
    const push = pushed.length ? await pushToDevices(supabase, pushed.map((a) => ({ title: a.title, body: a.body })), { url, badge: unseen }).catch(() => null) : null;
    return {
      recorded: results.length,
      unseen,
      pushedTo: push?.sent ?? 0,
      alerts: alerts.map((a) => ({ id: a.id, kind: a.kind, title: a.title, body: a.body, productId: a.product_id, push: PUSHED.has(a.kind as AlertKind) })),
    };
  });
}
