export type SeenAccount = { memberId: string; login: string; at?: number };
type ShopLink = { id: string; name: string; vintedMemberId: string | null };

/**
 * Que faire des comptes Vinted vus par l'extension ?
 * - known : déjà reliés à une boutique, rien à faire ;
 * - create : toutes les boutiques ont leur compte → une boutique neuve chacun, sans question ;
 * - ask : une boutique attend encore son compte → on demande d'un clic (un compte à la fois,
 *   le plus récent), pour ne jamais relier le mauvais.
 */
export function planSeenAccounts<S extends ShopLink>(accounts: SeenAccount[], shops: S[]): { known: string[]; create: SeenAccount[]; ask: SeenAccount | null; free: S[] } {
  const linked = new Set(shops.map((s) => s.vintedMemberId).filter(Boolean));
  const known = accounts.filter((a) => linked.has(a.memberId)).map((a) => a.memberId);
  const unknown = accounts.filter((a) => !linked.has(a.memberId)).sort((a, b) => (b.at ?? 0) - (a.at ?? 0));
  const free = shops.filter((s) => !s.vintedMemberId);
  if (!free.length) return { known, create: unknown, ask: null, free };
  return { known, create: [], ask: unknown[0] ?? null, free };
}
