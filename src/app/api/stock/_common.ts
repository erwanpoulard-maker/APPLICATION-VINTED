import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";
import { STOCK_NOT_READY, stockClient } from "@/lib/stock/store";

/**
 * Appelé par l'extension Vendia (dans Chrome, avec la session Vendia de la personne) ou par Vendia lui-même.
 * Une autre page web ne peut pas s'en servir : l'origine doit être Vendia ou une extension.
 */
export async function stockRoute(request: Request, run: (supabase: SupabaseClient<Database>) => Promise<object>): Promise<Response> {
  const origin = request.headers.get("origin");
  const own = new URL(request.url).origin;
  if (origin && origin !== own && !origin.startsWith("chrome-extension://")) return Response.json({ error: "Origine refusée." }, { status: 403 });
  const supabase = await stockClient();
  if (!supabase) return Response.json({ error: "Reconnectez-vous à Vendia." }, { status: 401 });
  try {
    return Response.json(await run(supabase), { headers: { "cache-control": "no-store" } });
  } catch (error) {
    const message = error instanceof Error && error.message === STOCK_NOT_READY ? STOCK_NOT_READY : "Le suivi du stock n’a pas abouti, réessayez.";
    if (message !== STOCK_NOT_READY) console.error("stock:", error);
    return Response.json({ error: message }, { status: 500 });
  }
}
