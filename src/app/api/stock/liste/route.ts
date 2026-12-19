import { unseenAlerts, watchlist } from "@/lib/stock/store";
import { stockRoute } from "../_common";

/** Pour l'extension : les produits suivis (toutes boutiques) et le nombre d'alertes pas encore vues. */
export async function GET(request: Request) {
  return stockRoute(request, async (supabase) => {
    const [products, unseen] = await Promise.all([watchlist(supabase), unseenAlerts(supabase)]);
    return { products, unseen };
  });
}
