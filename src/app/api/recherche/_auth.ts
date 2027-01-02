import { getAcces } from "@/lib/acces/acces";
import { SourcingError } from "@/lib/sourcing/agents";
import { NOT_READY, STOCK_NOT_READY } from "@/lib/sourcing/store";
import { createClient } from "@/lib/supabase/server";

/** Réponse JSON commune : la personne doit être connectée ; les erreurs sont dites simplement. */
export async function handle(run: () => Promise<object>): Promise<Response> {
  const supabase = await createClient();
  const { data: auth } = (await supabase?.auth.getUser()) ?? { data: null };
  if (!supabase || !auth?.user) return Response.json({ error: "Reconnectez-vous." }, { status: 401 });
  // « Dropshipping » est un outil interne : seul le propriétaire de Vendia s'en sert.
  if (!(await getAcces()).interne) return Response.json({ error: "Cette partie n’est pas ouverte." }, { status: 403 });
  try {
    return Response.json(await run());
  } catch (error) {
    const connue = error instanceof SourcingError || (error instanceof Error && (error.message === NOT_READY || error.message === STOCK_NOT_READY));
    if (!connue) console.error("dropshipping:", error);
    return Response.json({ error: connue ? error.message : "Ça n’a pas abouti, réessayez." }, { status: 500 });
  }
}

/** Le corps JSON d'une demande, sans croire à sa forme. */
export const corps = async (request: Request) => ((await request.json().catch(() => null)) ?? {}) as Record<string, unknown>;

export const idDe = (v: unknown) => (typeof v === "string" && /^[0-9a-f-]{36}$/i.test(v) ? v : null);
