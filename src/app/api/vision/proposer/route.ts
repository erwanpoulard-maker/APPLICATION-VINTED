import { createClient } from "@/lib/supabase/server";
import { proposeFromPhotos } from "@/app/(app)/articles/ai-actions";

/**
 * Relecture d'un article par l'IA pour la page « Articles à compléter ».
 * Une route plutôt qu'une action serveur : les actions passent l'une après
 * l'autre, donc un « Enregistrer » cliqué pendant la lecture d'un autre article
 * attendait la fin de cette lecture et semblait ne rien faire.
 */
export const maxDuration = 60;

export async function POST(request: Request) {
  const supabase = await createClient();
  const { data: auth } = (await supabase?.auth.getUser()) ?? { data: null };
  if (!supabase || !auth?.user) return Response.json({ error: "Reconnecte-toi." }, { status: 401 });
  const body = (await request.json().catch(() => null)) as { itemId?: unknown } | null;
  const itemId = typeof body?.itemId === "string" && /^[0-9a-f-]{36}$/i.test(body.itemId) ? body.itemId : null;
  if (!itemId) return Response.json({ error: "Article inconnu." }, { status: 400 });
  return Response.json(await proposeFromPhotos(itemId));
}
