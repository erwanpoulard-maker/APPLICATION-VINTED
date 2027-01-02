import "server-only";

import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/env";

const RAISONS: Record<string, string> = {
  essai_fini: "Votre essai est terminé.",
  coupe: "Votre accès est fermé.",
  limite_essai: "Vous avez utilisé toute la reconnaissance de photos comprise dans l’essai. Vous pouvez continuer à remplir vos articles à la main.",
  limite_mois: "Vous avez atteint la limite de reconnaissance de photos de ce mois-ci. Elle repart le 1er du mois prochain.",
};

/**
 * À appeler juste avant chaque appel payant à l'IA. 1 unité ≈ une photo lue.
 * Renvoie null si c'est permis, sinon la phrase à montrer. Le compte est tenu
 * dans la base (ai_consume), le propriétaire n'a pas de limite.
 */
export async function consumeAi(units: number): Promise<string | null> {
  if (!isSupabaseConfigured) return null;
  const supabase = await createClient();
  const { data, error } = (await supabase?.rpc("ai_consume", { p_units: Math.max(1, Math.round(units)) })) ?? { data: null, error: null };
  // PGRST202 : la base n'a pas encore reçu « ajout-comptes.sql », il n'y a qu'un compte.
  if (error) return error.code === "PGRST202" ? null : "Vérification de votre accès impossible, réessayez.";
  return data ? (RAISONS[data] ?? "Reconnaissance de photos indisponible.") : null;
}
