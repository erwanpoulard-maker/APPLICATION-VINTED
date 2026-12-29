import { lireParametres } from "@/lib/sourcing/store";
import { unseenAlerts, watchlist } from "@/lib/stock/store";
import { stockRoute } from "../_common";

/** Pour l'extension : les objets suivis (toutes boutiques), les alertes pas encore vues, et « garder le PC éveillé ». */
export async function GET(request: Request) {
  return stockRoute(request, async (supabase) => {
    const [products, unseen, parametres] = await Promise.all([watchlist(supabase), unseenAlerts(supabase), lireParametres()]);
    return { products, unseen, eveil: parametres.reglages.eveil };
  });
}
