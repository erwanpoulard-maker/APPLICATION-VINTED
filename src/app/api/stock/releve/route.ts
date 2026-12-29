import { PUSHED, lienAlerte, type AlertKind } from "@/lib/stock/evaluate";
import { parseResults } from "@/lib/stock/page";
import { messageDe, pushToDevices } from "@/lib/stock/push";
import { claimPush, recordResults, unseenAlerts } from "@/lib/stock/store";
import { stockRoute } from "../_common";

/**
 * Relevés faits par l'extension sur les pages Temu : rangés, puis les alertes nouvelles
 * partent sur le téléphone. L'extension les affiche aussi sur le PC (elles sont renvoyées).
 */
export async function POST(request: Request) {
  return stockRoute(request, async (supabase) => {
    const results = parseResults(await request.json().catch(() => null));
    const alerts = await recordResults(supabase, results);
    const [unseen, aEnvoyer] = await Promise.all([unseenAlerts(supabase), claimPush(supabase, alerts)]);
    const origin = new URL(request.url).origin;
    const messages = aEnvoyer.map((a) => messageDe({ ...a, productId: a.product_id }, origin));
    const push = await pushToDevices(supabase, messages, unseen).catch(() => null);
    return {
      recorded: results.length,
      unseen,
      pushedTo: push?.sent ?? 0,
      alerts: alerts.map((a) => ({ id: a.id, kind: a.kind, title: a.title, body: a.body, productId: a.product_id, page: lienAlerte(a.kind, a.product_id), push: PUSHED.has(a.kind as AlertKind) })),
    };
  });
}
