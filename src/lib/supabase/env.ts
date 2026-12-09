/**
 * Variables publiques (visibles par le navigateur, sans danger grâce aux règles RLS).
 * La clé secrète Supabase n'est JAMAIS préfixée NEXT_PUBLIC_ et n'est lue que
 * côté serveur (voir admin.ts).
 */
export const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
export const supabasePublishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "";

/** Tant que la base n'est pas branchée, l'application s'affiche avec des écrans vides. */
export const isSupabaseConfigured = supabaseUrl !== "" && supabasePublishableKey !== "";
