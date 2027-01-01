/**
 * Envoyer des photos d'un article vers un autre : qui part, et dans quel ordre les deux articles
 * se retrouvent. La première photo d'un article est toujours sa photo principale.
 */
export interface Envoi {
  /** Les photos qui partent, dans l'ordre de l'article de départ. */
  partent: string[];
  /** Ce qui reste dans l'article de départ. */
  restent: string[];
  /** L'article d'arrivée une fois les photos reçues. */
  arrivee: string[];
}

/**
 * Les photos arrivent à la suite de celles déjà là. Avec `place` (l'ordre d'avant, pour annuler),
 * chacune retrouve son rang ; une photo ajoutée entre-temps se range à la fin.
 */
export function preparerEnvoi({ depart, cible, photos, place }: { depart: readonly string[]; cible: readonly string[]; photos: readonly string[]; place?: readonly string[] }): Envoi {
  const choisies = new Set(photos);
  const partent = depart.filter((id) => choisies.has(id));
  const suite = [...cible, ...partent];
  const rang = new Map((place ?? []).map((id, i) => [id, i]));
  const arrivee = place ? suite.map((id, i) => ({ id, r: rang.get(id) ?? place.length + i })).sort((a, b) => a.r - b.r).map((x) => x.id) : suite;
  return { partent, restent: depart.filter((id) => !choisies.has(id)), arrivee };
}

/** Les articles les plus proches dans l'ordre de création d'abord : une photo mal rangée vient souvent du vêtement d'à côté. */
export function plusProches<T extends { n: number }>(articles: readonly T[], n: number): T[] {
  return [...articles].sort((a, b) => Math.abs(a.n - n) - Math.abs(b.n - n) || b.n - a.n);
}
