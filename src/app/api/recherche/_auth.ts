import { createClient } from "@/lib/supabase/server";
import { getAcces } from "@/lib/acces/acces";
import { SourcingError } from "@/lib/sourcing/agents";
import { NOT_READY } from "@/lib/sourcing/store";

/** Réponse JSON commune : la personne doit être connectée ; les erreurs sont dites simplement. */
export async function handle(run: () => Promise<object>): Promise<Response> {
  const supabase = await createClient();
  const { data: auth } = (await supabase?.auth.getUser()) ?? { data: null };
  if (!supabase || !auth?.user) return Response.json({ error: "Reconnectez-vous." }, { status: 401 });
  // « Trouver » est un outil interne : seul le propriétaire de Vendia s'en sert.
  if (!(await getAcces()).interne) return Response.json({ error: "Cette partie n’est pas ouverte." }, { status: 403 });
  try {
    return Response.json(await run());
  } catch (error) {
    const message = error instanceof SourcingError || (error instanceof Error && error.message === NOT_READY) ? error.message : "La recherche n’a pas abouti, réessayez.";
    if (!(error instanceof SourcingError)) console.error("recherche:", error);
    return Response.json({ error: message }, { status: 500 });
  }
}
