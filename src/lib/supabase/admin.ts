import "server-only";

import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import type { Database } from "./database.types";
import { supabaseUrl } from "./env";

/**
 * Client « administrateur » : contourne les règles RLS.
 * Réservé aux traitements serveur (exports, sauvegardes, tâches).
 * La clé secrète ne vit que dans les variables d'environnement du serveur.
 */
export function createAdminClient() {
  const secret = process.env.SUPABASE_SECRET_KEY;
  if (!supabaseUrl || !secret) throw new Error("SUPABASE_SECRET_KEY manquante côté serveur");
  return createSupabaseClient<Database>(supabaseUrl, secret, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
