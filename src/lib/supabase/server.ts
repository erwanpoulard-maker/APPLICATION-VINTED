import "server-only";

import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { connection } from "next/server";
import type { Database } from "./database.types";
import { isSupabaseConfigured, supabasePublishableKey, supabaseUrl } from "./env";

/**
 * Client Supabase pour les composants serveur et les actions.
 * Il agit au nom de l'utilisateur connecté : les règles RLS s'appliquent.
 * Retourne null tant que la base n'est pas configurée.
 */
export async function createClient() {
  // Données propres à l'utilisateur : toujours lues au moment de la visite, jamais figées au build.
  await connection();
  if (!isSupabaseConfigured) return null;
  const cookieStore = await cookies();
  return createServerClient<Database>(supabaseUrl, supabasePublishableKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          for (const { name, value, options } of cookiesToSet) cookieStore.set(name, value, options);
        } catch {
          // Appelé depuis un composant serveur : le proxy rafraîchit déjà la session.
        }
      },
    },
  });
}

/** Compte de l'utilisateur connecté (une personne = un compte pour l'instant). */
export async function getCurrentAccountId(): Promise<string | null> {
  const supabase = await createClient();
  if (!supabase) return null;
  const { data } = await supabase.from("account_members").select("account_id").limit(1).maybeSingle();
  return data?.account_id ?? null;
}
