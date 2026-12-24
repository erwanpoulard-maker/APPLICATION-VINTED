/**
 * Du calcul pur : transforme la réponse du modèle (« quelle part de chaque point
 * est du vêtement ? ») en découpe nette. Aucun accès au navigateur ici.
 */

export interface Masque {
  w: number;
  h: number;
  /** 0 = fond, 1 = vêtement. */
  v: Float32Array;
}
export interface Cadre {
  x: number;
  y: number;
  w: number;
  h: number;
}

const SEUIL = 0.35;

/** Lit le masque entre deux points (bilinéaire). x et y vont de 0 à 1. */
export function lire(m: Masque, x: number, y: number): number {
  const fx = Math.min(m.w - 1, Math.max(0, x * m.w - 0.5));
  const fy = Math.min(m.h - 1, Math.max(0, y * m.h - 0.5));
  const x0 = Math.floor(fx);
  const y0 = Math.floor(fy);
  const x1 = Math.min(m.w - 1, x0 + 1);
  const y1 = Math.min(m.h - 1, y0 + 1);
  const a = fx - x0;
  const b = fy - y0;
  const { v, w } = m;
  return (v[y0 * w + x0] * (1 - a) + v[y0 * w + x1] * a) * (1 - b) + (v[y1 * w + x0] * (1 - a) + v[y1 * w + x1] * a) * b;
}

/** Cadre (0 à 1) de ce qui dépasse le seuil, élargi de `marge`. null si rien. */
export function cadreDe(m: Masque, seuil: number, marge: number): Cadre | null {
  let x0 = m.w, y0 = m.h, x1 = -1, y1 = -1;
  for (let y = 0; y < m.h; y++)
    for (let x = 0; x < m.w; x++)
      if (m.v[y * m.w + x] > seuil) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
  if (x1 < 0) return null;
  const dx = (x1 - x0 + 1) * marge;
  const dy = (y1 - y0 + 1) * marge;
  const a = Math.max(0, (x0 - dx) / m.w);
  const b = Math.max(0, (y0 - dy) / m.h);
  return { x: a, y: b, w: Math.min(1, (x1 + 1 + dx) / m.w) - a, h: Math.min(1, (y1 + 1 + dy) / m.h) - b };
}

/** Réunit le passage sur la photo entière et le passage rapproché : on garde le plus sûr des deux. */
export function reunir(entier: Masque, proche: Masque, cadre: Cadre, w: number, h: number): Masque {
  const v = new Float32Array(w * h);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const px = (x + 0.5) / w;
      const py = (y + 0.5) / h;
      let a = lire(entier, px, py);
      const cx = (px - cadre.x) / cadre.w;
      const cy = (py - cadre.y) / cadre.h;
      if (cx >= 0 && cx <= 1 && cy >= 0 && cy <= 1) a = Math.max(a, lire(proche, cx, cy));
      v[y * w + x] = a;
    }
  return { w, h, v };
}

/** Morceaux d'un seul tenant (voisins à gauche, droite, haut, bas). */
function morceaux(dedans: (i: number) => boolean, w: number, h: number) {
  const n = new Int32Array(w * h);
  const list: { id: number; aire: number; bord: boolean; hautBas: boolean; cx: number; cy: number }[] = [];
  const pile: number[] = [];
  for (let s = 0; s < n.length; s++) {
    if (n[s] || !dedans(s)) continue;
    const id = list.length + 1;
    let aire = 0, sx = 0, sy = 0, bord = false, hautBas = false;
    n[s] = id;
    pile.push(s);
    while (pile.length) {
      const i = pile.pop()!;
      const x = i % w;
      const y = (i - x) / w;
      aire++;
      sx += x;
      sy += y;
      if (y === 0 || y === h - 1) hautBas = bord = true;
      if (x === 0 || x === w - 1) bord = true;
      if (x > 0 && !n[i - 1] && dedans(i - 1)) { n[i - 1] = id; pile.push(i - 1); }
      if (x < w - 1 && !n[i + 1] && dedans(i + 1)) { n[i + 1] = id; pile.push(i + 1); }
      if (y > 0 && !n[i - w] && dedans(i - w)) { n[i - w] = id; pile.push(i - w); }
      if (y < h - 1 && !n[i + w] && dedans(i + w)) { n[i + w] = id; pile.push(i + w); }
    }
    list.push({ id, aire, bord, hautBas, cx: sx / aire / w, cy: sy / aire / h });
  }
  return { n, list };
}

/**
 * Garde le vêtement et retire ce que le modèle a pris avec lui (un cadre au mur, un meuble) ;
 * rebouche les petits trous (l'étiquette en cuir d'un jean, prise pour du fond).
 * Renvoie la part de la photo occupée, pour savoir si la découpe est crédible.
 */
export function nettoyer(m: Masque): { masque: Masque; part: number } {
  const { w, h } = m;
  const v = Float32Array.from(m.v);
  const { n, list } = morceaux((i) => v[i] > SEUIL, w, h);
  if (!list.length) return { masque: { w, h, v }, part: 0 };
  // Le vêtement : le plus grand morceau, en préférant ce qui est au centre et ne sort pas de la photo.
  const note = (c: (typeof list)[number]) => c.aire * (1.35 - Math.hypot(c.cx - 0.5, c.cy - 0.5)) * (c.hautBas ? 0.7 : 1);
  const main = list.reduce((a, b) => (note(b) > note(a) ? b : a));
  const garde = new Set(list.filter((c) => c === main || (!c.bord && c.aire >= main.aire * 0.2)).map((c) => c.id));
  let aire = 0;
  for (let i = 0; i < v.length; i++) {
    if (n[i] && !garde.has(n[i])) v[i] = 0;
    else if (n[i]) aire++;
  }
  // Halo laissé autour d'un morceau retiré.
  for (let i = 0; i < v.length; i++) {
    if (v[i] === 0 || n[i]) continue;
    const x = i % w;
    const voisin = [x > 0 ? n[i - 1] : 0, x < w - 1 ? n[i + 1] : 0, n[i - w] ?? 0, n[i + w] ?? 0];
    if (voisin.some((k) => k && !garde.has(k)) && !voisin.some((k) => garde.has(k))) v[i] = 0;
  }
  const trous = morceaux((i) => v[i] <= 0.65, w, h);
  const petits = new Set(trous.list.filter((t) => !t.bord && t.aire < aire * 0.03).map((t) => t.id));
  if (petits.size) for (let i = 0; i < v.length; i++) if (petits.has(trous.n[i])) v[i] = 1;
  return { masque: { w, h, v }, part: aire / v.length };
}

/** Bord net mais pas en escalier. */
export function opacite(a: number): number {
  const t = Math.min(1, Math.max(0, (a - SEUIL) / 0.3));
  return t * t * (3 - 2 * t);
}

/** Découpe crédible ? Ni presque rien, ni toute la photo. */
export const credible = (part: number) => part > 0.04 && part < 0.9;
