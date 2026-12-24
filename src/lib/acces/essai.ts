/** « Il vous reste 3 jours », compté en jours entamés. */
export function joursRestants(fin: string, now: number = Date.now()): number {
  return Math.max(0, Math.ceil((Date.parse(fin) - now) / 86_400_000));
}

/** Code de remise, collé seul ou dans son lien complet. */
export function lireCode(saisie: string): string | null {
  const brut = saisie.trim();
  const code = (/[?&]remise=([^&#\s]+)/.exec(brut)?.[1] ?? brut).toLowerCase();
  return /^[0-9a-f]{12}$/.test(code) ? code : null;
}
