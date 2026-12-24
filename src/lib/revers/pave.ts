export interface Case<T> {
  a: T;
  /** En pour cent de la surface totale. */
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * Découpe un rectangle en cases proportionnelles à la valeur de chacun.
 * `ratio` : largeur / hauteur réelle de la surface, pour garder des cases proches du carré.
 */
export function pave<T extends { valeur: number }>(liste: T[], ratio: number, x = 0, y = 0, w = 100, h = 100): Case<T>[] {
  if (!liste.length) return [];
  if (liste.length === 1) return [{ a: liste[0], x, y, w, h }];
  const total = liste.reduce((s, a) => s + a.valeur, 0);
  let coupe = 1;
  let part = liste[0].valeur;
  let ecart = Infinity;
  for (let i = 0, cumul = 0; i < liste.length - 1; i++) {
    cumul += liste[i].valeur;
    const d = Math.abs(cumul - total / 2);
    if (d < ecart) {
      ecart = d;
      coupe = i + 1;
      part = cumul;
    }
  }
  const r = total ? part / total : coupe / liste.length;
  const [g, d] = [liste.slice(0, coupe), liste.slice(coupe)];
  return w * ratio > h * 1.15
    ? [...pave(g, ratio, x, y, w * r, h), ...pave(d, ratio, x + w * r, y, w * (1 - r), h)]
    : [...pave(g, ratio, x, y, w, h * r), ...pave(d, ratio, x, y + h * r, w, h * (1 - r))];
}
