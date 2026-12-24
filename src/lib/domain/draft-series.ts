/**
 * Une série gardée par l'extension ne compte plus quand aucun des articles qui lui restent
 * n'est encore à envoyer : tous ont été mis en vente, vendus ou supprimés entre-temps.
 * Série terminée : on regarde tous ses articles. Série arrêtée ou en cours : ceux qui restent à passer.
 */
export function serieDepassee(serie: { codes: string[]; index: number }, aEnvoyer: Iterable<string>): boolean {
  const encore = new Set(aEnvoyer);
  const concernes = serie.index >= serie.codes.length ? serie.codes : serie.codes.slice(serie.index);
  return !concernes.some((c) => encore.has(c));
}
