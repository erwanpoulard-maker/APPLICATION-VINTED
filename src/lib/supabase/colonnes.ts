/** Colonne inconnue de la base : le code est en ligne, son ajout SQL pas encore passé dans Supabase. */
export function colonneAbsente(error: { code?: string; message?: string } | null | undefined): boolean {
  return !!error && (error.code === "PGRST204" || error.code === "42703" || /column/i.test(error.message ?? ""));
}
