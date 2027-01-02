/**
 * Retouche douce des photos, entièrement dans le navigateur.
 *
 * Principe des photographes produit : une retouche réussie ne se voit pas.
 * On corrige la prise de vue (lumière, dominante de couleur, photo penchée,
 * cadrage trop large), jamais le vêtement lui-même : pas de lissage, pas de
 * saturation, pas de défaut gommé, pas de découpe.
 *
 * Ce fichier ne dépend pas du navigateur (pixels RGBA bruts) : il est testé
 * tel quel et le rendu (retouch-render.ts) ne fait que décoder et encoder.
 * L'original n'est jamais modifié : on produit une nouvelle image à côté.
 */

export interface Pixels {
  width: number;
  height: number;
  /** RGBA, 4 octets par pixel. */
  data: Uint8ClampedArray;
}

export interface RetouchSettings {
  v: 1;
  /** 0 à 1 : force de la correction de lumière, de couleur et du fond. */
  intensity: number;
  light: boolean;
  color: boolean;
  straighten: boolean;
  /** Angle choisi à la main (degrés) ; null = angle trouvé automatiquement. */
  angle: number | null;
  crop: boolean;
  background: boolean;
  /** Fond refait par Gemini, sur demande (l'original est gardé). */
  gemini?: true;
}

/** Rectangle en fractions de l'image (0 à 1). */
export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface RetouchAnalysis {
  /** Inclinaison trouvée (degrés), 0 si rien de sûr. */
  angle: number;
  /** Vrai quand le vêtement se détache nettement du fond (photo d'ensemble). */
  garmentFound: boolean;
  /** Contour du vêtement (fractions de l'image d'origine). */
  garment: Box | null;
  /** Courbe de lumière complète (avant dosage par l'intensité). */
  levels: Uint8Array;
  /** Gains rouge, vert, bleu pour neutraliser la dominante (1 = rien). */
  gains: [number, number, number];
  /** Masque du fond (0 à 1) et couleur adoucie du fond, à la taille d'analyse. */
  mask: Float32Array;
  calm: Float32Array;
  maskWidth: number;
  maskHeight: number;
  /** Ce qui a été trouvé, en phrases simples. */
  notes: string[];
}

export const DEFAULT_INTENSITY = 0.7;

/** Réglages proposés d'office : seulement ce qui est sûr pour cette photo. */
export function defaultSettings(a: RetouchAnalysis): RetouchSettings {
  return {
    v: 1,
    intensity: DEFAULT_INTENSITY,
    light: true,
    color: true,
    straighten: a.angle !== 0,
    angle: null,
    crop: a.garmentFound,
    background: a.garmentFound,
  };
}

/**
 * État enregistré d'une photo : pas encore proposée, retouche refusée
 * (« garder l'original », on ne la repropose plus), ou retouchée.
 */
export function retouchState(raw: unknown): "none" | "declined" | "done" {
  if (!raw || typeof raw !== "object" || isMannequin(raw)) return "none";
  return (raw as Record<string, unknown>).declined === true ? "declined" : "done";
}

/** Vrai pour une photo mannequin créée par IA : jamais la photo principale, jamais retouchée, jamais relue comme une vraie photo. */
export function isMannequin(raw: unknown): boolean {
  return !!raw && typeof raw === "object" && (raw as Record<string, unknown>).mannequin === true;
}

/** Vrai si la version en ligne a un fond refait par Gemini. */
export function hasGeminiBackground(raw: unknown): boolean {
  return retouchState(raw) === "done" && (raw as Record<string, unknown>).gemini === true;
}

/** Relit des réglages enregistrés (base de données) sans faire confiance à leur forme. */
export function parseSettings(raw: unknown): RetouchSettings | null {
  if (retouchState(raw) !== "done") return null;
  const r = raw as Record<string, unknown>;
  const num = (x: unknown) => (typeof x === "number" && Number.isFinite(x) ? x : null);
  return {
    v: 1,
    intensity: Math.min(1, Math.max(0, num(r.intensity) ?? DEFAULT_INTENSITY)),
    light: r.light !== false,
    color: r.color !== false,
    straighten: r.straighten === true,
    angle: num(r.angle) === null ? null : Math.max(-MAX_ANGLE, Math.min(MAX_ANGLE, num(r.angle)!)),
    crop: r.crop === true,
    background: r.background === true,
  };
}

export const MAX_ANGLE = 8;

// ------------------------------------------------------------------ outils

const luma = (r: number, g: number, b: number) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
const clamp = (x: number, lo: number, hi: number) => (x < lo ? lo : x > hi ? hi : x);

/** Réduction par moyenne de blocs (rapide, sans crénelage). */
export function downscale(src: Pixels, maxSide: number): Pixels {
  const ratio = Math.min(1, maxSide / Math.max(src.width, src.height));
  const w = Math.max(1, Math.round(src.width * ratio));
  const h = Math.max(1, Math.round(src.height * ratio));
  if (w === src.width && h === src.height) return src;
  const out = new Uint8ClampedArray(w * h * 4);
  const sx = src.width / w;
  const sy = src.height / h;
  for (let y = 0; y < h; y++) {
    const y0 = Math.floor(y * sy);
    const y1 = Math.max(y0 + 1, Math.floor((y + 1) * sy));
    for (let x = 0; x < w; x++) {
      const x0 = Math.floor(x * sx);
      const x1 = Math.max(x0 + 1, Math.floor((x + 1) * sx));
      let r = 0, g = 0, b = 0, n = 0;
      for (let yy = y0; yy < y1; yy++) {
        let i = (yy * src.width + x0) * 4;
        for (let xx = x0; xx < x1; xx++, i += 4) {
          r += src.data[i];
          g += src.data[i + 1];
          b += src.data[i + 2];
          n++;
        }
      }
      const o = (y * w + x) * 4;
      out[o] = r / n;
      out[o + 1] = g / n;
      out[o + 2] = b / n;
      out[o + 3] = 255;
    }
  }
  return { width: w, height: h, data: out };
}

/** Flou en boîte séparable sur un plan de valeurs (rayon en pixels). */
function boxBlur(plane: Float32Array, w: number, h: number, radius: number): Float32Array {
  if (radius < 1) return plane.slice();
  const tmp = new Float32Array(w * h);
  const out = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    let acc = 0;
    const row = y * w;
    for (let x = -radius; x <= radius; x++) acc += plane[row + clamp(x, 0, w - 1)];
    for (let x = 0; x < w; x++) {
      tmp[row + x] = acc / (2 * radius + 1);
      acc += plane[row + clamp(x + radius + 1, 0, w - 1)] - plane[row + clamp(x - radius, 0, w - 1)];
    }
  }
  for (let x = 0; x < w; x++) {
    let acc = 0;
    for (let y = -radius; y <= radius; y++) acc += tmp[clamp(y, 0, h - 1) * w + x];
    for (let y = 0; y < h; y++) {
      out[y * w + x] = acc / (2 * radius + 1);
      acc += tmp[clamp(y + radius + 1, 0, h - 1) * w + x] - tmp[clamp(y - radius, 0, h - 1) * w + x];
    }
  }
  return out;
}

// ------------------------------------------------------------- lumière

/**
 * Courbe de lumière façon « niveaux automatiques » prudents : on retire une
 * partie du voile (noirs grisâtres), on rend un peu d'éclat aux blancs ternes
 * et on recentre les tons moyens, sans jamais brûler les blancs.
 */
export function lightCurve(img: Pixels): Uint8Array {
  const hist = new Uint32Array(256);
  const n = img.width * img.height;
  for (let i = 0; i < n; i++) {
    const o = i * 4;
    hist[Math.round(luma(img.data[o], img.data[o + 1], img.data[o + 2]))]++;
  }
  const pct = (p: number) => {
    let acc = 0;
    for (let v = 0; v < 256; v++) {
      acc += hist[v];
      if (acc >= p * n) return v;
    }
    return 255;
  };
  const lo = pct(0.005);
  const hi = pct(0.995);
  const med = pct(0.5);

  const black = Math.min(lo * 0.6, 18);
  const white = hi >= 240 ? 255 : Math.max(hi + (255 - hi) * 0.3, 200);
  let span = white - black;
  // Pas plus de 25 % d'étirement : au-delà, le bruit et les aplats se voient.
  span = Math.max(span, 255 / 1.25);

  const stretched = (v: number) => clamp(((v - black) / span) * 255, 0, 255);
  const m = clamp(stretched(med) / 255, 0.02, 0.98);
  const target = m + clamp(0.46 - m, -0.05, 0.08);
  const gamma = clamp(Math.log(target) / Math.log(m), 0.78, 1.2);

  const lut = new Uint8Array(256);
  for (let v = 0; v < 256; v++) lut[v] = Math.round(255 * Math.pow(stretched(v) / 255, gamma));
  return lut;
}

// ------------------------------------------------------------- couleur

/**
 * Dominante de couleur, mesurée sur ce qui devrait être blanc ou gris :
 * pixels clairs et presque sans couleur (étiquette, vêtement blanc, reflet de
 * la fenêtre). Le bois de la table, très coloré, n'est pas pris en compte :
 * on ne « neutralise » jamais un fond coloré, seulement la lumière.
 */
export function colorGains(img: Pixels): [number, number, number] {
  const n = img.width * img.height;
  const ys = new Float32Array(n);
  for (let i = 0; i < n; i++) ys[i] = luma(img.data[i * 4], img.data[i * 4 + 1], img.data[i * 4 + 2]);
  const sorted = Float32Array.from(ys).sort();
  const p75 = sorted[Math.floor(n * 0.75)];
  let r = 0, g = 0, b = 0, count = 0;
  for (let i = 0; i < n; i++) {
    if (ys[i] < Math.max(p75, 110) || ys[i] > 250) continue;
    const o = i * 4;
    const R = img.data[o], G = img.data[o + 1], B = img.data[o + 2];
    const mx = Math.max(R, G, B);
    if ((mx - Math.min(R, G, B)) / mx > 0.2) continue;
    r += R;
    g += G;
    b += B;
    count++;
  }
  if (count < n * 0.015) return [1, 1, 1];
  const avg = (r + g + b) / 3;
  // Correction à 60 % et bornée : une lumière chaude reste un peu chaude.
  const gain = (c: number) => clamp(1 + 0.6 * (avg / c - 1), 0.92, 1.08);
  const out: [number, number, number] = [gain(r), gain(g), gain(b)];
  return out.every((x) => Math.abs(x - 1) < 0.01) ? [1, 1, 1] : out;
}

// ---------------------------------------------------------------- fond

interface Segmentation {
  /** 1 = fond (relié au bord), 0 = autre chose. */
  background: Uint8Array;
  /** 1 = le vêtement principal. */
  garment: Uint8Array;
  box: Box | null;
  confident: boolean;
}

/**
 * Espace « teinte » : clarté + couleur divisée par la clarté. Le bois d'une
 * table garde la même teinte orangée dans l'ombre comme près de la fenêtre :
 * seule sa clarté varie, ce qui le distingue d'un vêtement bleu, gris ou blanc.
 */
function opp(d: Uint8ClampedArray, o: number): [number, number, number] {
  const r = d[o], g = d[o + 1], b = d[o + 2];
  const l = luma(r, g, b);
  const den = Math.max(l, 24);
  return [l, (r - g) / den, ((r + g) / 2 - b) / den];
}

const angleGap = (a: number, b: number) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));

export function segment(img: Pixels): Segmentation {
  const { width: w, height: h, data } = img;
  const n = w * h;
  const band = Math.max(2, Math.round(Math.min(w, h) * 0.04));

  // 1. Couleur du fond : le groupe de couleurs le plus présent sur les bords.
  const border: [number, number, number][] = [];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (x >= band && x < w - band && y >= band && y < h - band) continue;
      border.push(opp(data, (y * w + x) * 4));
    }
  }
  const k = 3;
  const byL = [...border].sort((a, b) => a[0] - b[0]);
  let centers = [0.17, 0.5, 0.83].map((q) => [...byL[Math.floor(q * (byL.length - 1))]]);
  // (départ réparti sur la clarté, puis regroupement surtout par la teinte)
  let assign = new Uint8Array(border.length);
  for (let it = 0; it < 10; it++) {
    const sums = centers.map(() => [0, 0, 0, 0]);
    assign = new Uint8Array(border.length);
    border.forEach((p, i) => {
      let best = 0, bestD = Infinity;
      centers.forEach((c, j) => {
        const d = ((p[0] - c[0]) / 120) ** 2 + (p[1] - c[1]) ** 2 + (p[2] - c[2]) ** 2;
        if (d < bestD) {
          bestD = d;
          best = j;
        }
      });
      assign[i] = best;
      sums[best][0] += p[0];
      sums[best][1] += p[1];
      sums[best][2] += p[2];
      sums[best][3]++;
    });
    centers = sums.map((s, j) => (s[3] ? [s[0] / s[3], s[1] / s[3], s[2] / s[3]] : centers[j]));
  }
  const sizes = Array.from({ length: k }, (_, j) => assign.filter((a) => a === j).length);
  const main = sizes.indexOf(Math.max(...sizes));
  const mu = centers[main];
  const sd = [0, 0, 0];
  border.forEach((p, i) => {
    if (assign[i] !== main) return;
    for (let c = 0; c < 3; c++) sd[c] += (p[c] - mu[c]) ** 2;
  });
  const tol = sd.map((s, c) => Math.max(Math.sqrt(s / sizes[main]) * 3, [0, 0.07, 0.07][c]));

  // 2. Fond = pixels de cette couleur reliés au bord (pas de découpe : on
  //    remplit depuis l'extérieur, un vêtement de couleur proche reste entier).
  // Fond coloré (bois, parquet) : même teinte, saturation qui baisse dans les
  // reflets de la fenêtre. Fond neutre (drap, carton blanc) : couleur proche.
  const m0 = Math.hypot(mu[1], mu[2]);
  const h0 = Math.atan2(mu[2], mu[1]);
  let spread = 0;
  border.forEach((p, i) => {
    if (assign[i] === main) spread += angleGap(Math.atan2(p[2], p[1]), h0) ** 2;
  });
  const hueTol = Math.max(Math.sqrt(spread / sizes[main]) * 3, 0.2);
  const like = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    const p = opp(data, i * 4);
    const lightOk = p[0] > mu[0] * 0.45 && p[0] < Math.max(mu[0] * 1.6, mu[0] + 60);
    let ok: boolean;
    if (m0 > 0.2) {
      const m = Math.hypot(p[1], p[2]);
      ok = m > Math.max(0.3 * m0, 0.12) && m < 1.6 * m0 + 0.1 && angleGap(Math.atan2(p[2], p[1]), h0) < hueTol;
    } else {
      ok = ((p[1] - mu[1]) / tol[1]) ** 2 + ((p[2] - mu[2]) / tol[2]) ** 2 < 1;
    }
    like[i] = ok && lightOk ? 1 : 0;
  }
  const background = new Uint8Array(n);
  const stack: number[] = [];
  const push = (i: number) => {
    if (like[i] && !background[i]) {
      background[i] = 1;
      stack.push(i);
    }
  };
  for (let x = 0; x < w; x++) {
    push(x);
    push((h - 1) * w + x);
  }
  for (let y = 0; y < h; y++) {
    push(y * w);
    push(y * w + w - 1);
  }
  while (stack.length) {
    const i = stack.pop()!;
    const x = i % w;
    if (x > 0) push(i - 1);
    if (x < w - 1) push(i + 1);
    if (i >= w) push(i - w);
    if (i < n - w) push(i + w);
  }

  // 3. Vêtement = la plus grande tache non-fond, de préférence au centre et
  //    loin des bords (un cadre au mur, des pieds, touchent le bord). Les
  //    taches sont d'abord « ouvertes » : un reflet relié au vêtement par un
  //    fil de quelques pixels s'en détache.
  const solidF = new Float32Array(n);
  for (let i = 0; i < n; i++) solidF[i] = background[i] ? 0 : 1;
  const solidBlur = boxBlur(solidF, w, h, 2);
  const solid = new Uint8Array(n);
  for (let i = 0; i < n; i++) solid[i] = solidBlur[i] > 0.999 ? 1 : 0;

  const label = new Int32Array(n).fill(-1);
  let best = -1, bestScore = 0;
  for (let s = 0; s < n; s++) {
    if (!solid[s] || label[s] >= 0) continue;
    const id = s;
    let area = 0, cx = 0, cy = 0;
    const edge = [0, 0, 0, 0];
    label[s] = id;
    stack.push(s);
    while (stack.length) {
      const i = stack.pop()!;
      const x = i % w, y = (i - x) / w;
      area++;
      cx += x;
      cy += y;
      if (y <= 2) edge[0]++;
      if (y >= h - 3) edge[1]++;
      if (x <= 2) edge[2]++;
      if (x >= w - 3) edge[3]++;
      for (const j of [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) {
        if (j >= 0 && j < n && solid[j] && label[j] < 0) {
          label[j] = id;
          stack.push(j);
        }
      }
    }
    const touched = [edge[0] / w, edge[1] / w, edge[2] / h, edge[3] / h].filter((t) => t > 0.08 * 3).length;
    const off = Math.hypot(cx / area / w - 0.5, cy / area / h - 0.5);
    const score = area * (1 - off) * 0.5 ** touched;
    if (score > bestScore) {
          bestScore = score;
          best = id;
        }
  }

  const garment = new Uint8Array(n);
  if (best < 0) return { background, garment, box: null, confident: false };
  const chosen = new Float32Array(n);
  for (let i = 0; i < n; i++) chosen[i] = label[i] === best ? 1 : 0;
  const grown = boxBlur(chosen, w, h, 3);
  const c = { area: 0, minX: w, minY: h, maxX: 0, maxY: 0 };
  for (let i = 0; i < n; i++) {
    if (grown[i] < 0.001 || background[i]) continue;
    garment[i] = 1;
    const x = i % w, y = (i - x) / w;
    c.area++;
    if (x < c.minX) c.minX = x;
    if (x > c.maxX) c.maxX = x;
    if (y < c.minY) c.minY = y;
    if (y > c.maxY) c.maxY = y;
  }

  // Bords touchés franchement (plus de 8 % du côté) : un gros plan d'étiquette
  // touche partout, un vêtement posé à plat rarement plus de deux côtés.
  const touch = { top: 0, bottom: 0, left: 0, right: 0 };
  for (let x = 0; x < w; x++) {
    if (garment[x]) touch.top++;
    if (garment[(h - 1) * w + x]) touch.bottom++;
  }
  for (let y = 0; y < h; y++) {
    if (garment[y * w]) touch.left++;
    if (garment[y * w + w - 1]) touch.right++;
  }
  const sides = [touch.top / w, touch.bottom / w, touch.left / h, touch.right / h].filter((t) => t > 0.08).length;
  // Part du bord occupée par le fond (après coup : le bois peut former
  // plusieurs groupes de clarté, c'est le résultat du remplissage qui compte).
  let onBorder = 0, borderCount = 0;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (x >= band && x < w - band && y >= band && y < h - band) continue;
      borderCount++;
      onBorder += background[y * w + x];
    }
  }
  const share = onBorder / borderCount;
  const areaShare = c.area / n;
  const confident = share >= 0.5 && areaShare >= 0.08 && areaShare <= 0.85 && sides <= 2;
  const box = { x: c.minX / w, y: c.minY / h, w: (c.maxX + 1 - c.minX) / w, h: (c.maxY + 1 - c.minY) / h };
  return { background, garment, box, confident };
}

// ------------------------------------------------------------ redresser

/**
 * Inclinaison de la photo, mesurée sur le contour du vêtement (ourlet,
 * épaules, côtés d'un pull plié), pas sur le veinage du bois qui part dans
 * tous les sens. On cherche l'angle pour lequel le contour « s'aligne » le
 * mieux sur des lignes horizontales et verticales (méthode classique de
 * redressement des documents). Renvoie 0 quand aucun angle ne se détache.
 */
export function tiltOf(garment: Uint8Array, w: number, h: number): number {
  const xs: number[] = [];
  const ys: number[] = [];
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x;
      if (!garment[i]) continue;
      if (!garment[i - 1] || !garment[i + 1] || !garment[i - w] || !garment[i + w]) {
        xs.push(x - w / 2);
        ys.push(y - h / 2);
      }
    }
  }
  if (xs.length < 40) return 0;
  const size = Math.ceil(Math.hypot(w, h)) + 2;
  const rows = new Float32Array(size);
  const cols = new Float32Array(size);
  const score = (deg: number) => {
    const t = (deg * Math.PI) / 180;
    const c = Math.cos(t), s = Math.sin(t);
    rows.fill(0);
    cols.fill(0);
    for (let k = 0; k < xs.length; k++) {
      rows[Math.round(-xs[k] * s + ys[k] * c + size / 2)]++;
      cols[Math.round(xs[k] * c + ys[k] * s + size / 2)]++;
    }
    let sum = 0;
    for (let i = 0; i < size; i++) sum += rows[i] * rows[i] + cols[i] * cols[i];
    return sum;
  };
  let best = 0, bestScore = -1;
  for (let deg = -MAX_ANGLE; deg <= MAX_ANGLE + 1e-9; deg += 0.25) {
    const sc = score(deg);
    if (sc > bestScore) {
          bestScore = sc;
          best = deg;
        }
  }
  // Affiner autour du meilleur angle.
  for (let deg = best - 0.2; deg <= best + 0.2 + 1e-9; deg += 0.05) {
    const sc = score(deg);
    if (sc > bestScore) {
          bestScore = sc;
          best = deg;
        }
  }
  // Il faut un vrai gain par rapport à la photo telle quelle.
  if (bestScore < score(0) * 1.12) return 0;
  const angle = Math.round(best * 10) / 10;
  return Math.abs(angle) < 0.4 || Math.abs(angle) >= MAX_ANGLE ? 0 : angle;
}

// -------------------------------------------------------------- analyse

/** Analyse une fois (sur une petite version) tout ce dont le rendu a besoin. */
export function analyze(src: Pixels): RetouchAnalysis {
  const small = downscale(src, 320);
  const { width: w, height: h } = small;
  const seg = segment(small);
  const angle = seg.confident ? tiltOf(seg.garment, w, h) : 0;
  const levels = lightCurve(small);
  const gains = colorGains(small);

  // Masque du fond rentré de 2 pixels puis adouci : la transition se fait
  // entièrement dans le fond, le contour du vêtement n'est jamais touché.
  const n = w * h;
  const eroded = new Float32Array(n);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let ok = 1;
      for (let dy = -2; dy <= 2 && ok; dy++) {
        for (let dx = -2; dx <= 2; dx++) {
          const xx = clamp(x + dx, 0, w - 1), yy = clamp(y + dy, 0, h - 1);
          if (!seg.background[yy * w + xx]) {
            ok = 0;
            break;
          }
        }
      }
      eroded[y * w + x] = ok;
    }
  }
  const mask = boxBlur(eroded, w, h, 2);

  // Couleur du fond adoucie, calculée seulement avec des pixels de fond (pas
  // de halo du vêtement) : le veinage et les petites taches s'estompent.
  const calm = new Float32Array(n * 3);
  const weight = new Float32Array(n);
  for (let i = 0; i < n; i++) weight[i] = seg.background[i];
  const wb = boxBlur(weight, w, h, 6);
  for (let c = 0; c < 3; c++) {
    const plane = new Float32Array(n);
    for (let i = 0; i < n; i++) plane[i] = seg.background[i] * small.data[i * 4 + c];
    const blurred = boxBlur(plane, w, h, 6);
    for (let i = 0; i < n; i++) calm[i * 3 + c] = wb[i] > 0.01 ? blurred[i] / wb[i] : small.data[i * 4 + c];
  }
  // Un peu moins de couleur dans le fond : le vêtement ressort, sans changer.
  for (let i = 0; i < n; i++) {
    const y = luma(calm[i * 3], calm[i * 3 + 1], calm[i * 3 + 2]);
    for (let c = 0; c < 3; c++) calm[i * 3 + c] = y + (calm[i * 3 + c] - y) * 0.8;
  }

  const notes: string[] = [];
  if (seg.confident) notes.push("Vêtement repéré sur le fond.");
  else notes.push("Gros plan ou fond chargé : cadrage et fond laissés tels quels.");
  if (angle) notes.push(`Photo penchée d’environ ${Math.abs(angle).toLocaleString("fr-FR")}°.`);
  if (gains.every((g) => g === 1)) notes.push("Pas de blanc de référence : couleurs laissées telles quelles.");

  return {
    angle,
    garmentFound: seg.confident,
    garment: seg.box,
    levels,
    gains,
    mask: seg.confident ? mask : new Float32Array(n),
    calm,
    maskWidth: w,
    maskHeight: h,
    notes,
  };
}

// ------------------------------------------------------------- cadrage

export interface Frame {
  /** Angle appliqué (degrés). */
  angle: number;
  /** Centre et taille de la zone gardée, en pixels de l'original, dans le repère redressé. */
  cx: number;
  cy: number;
  w: number;
  h: number;
}

/**
 * Zone gardée : même format que l'original (une photo en portrait reste en
 * portrait), vêtement entier avec une marge, et jamais de coin vide après
 * redressement.
 */
export function frameFor(width: number, height: number, a: RetouchAnalysis, s: RetouchSettings): Frame {
  const angle = s.straighten ? (s.angle ?? a.angle) : 0;
  const rad = (Math.abs(angle) * Math.PI) / 180;
  const cos = Math.cos(rad), sin = Math.sin(rad);
  // Plus grand rectangle de même format qui tient dans l'image tournée.
  const fit = Math.min(width / (width * cos + height * sin), height / (width * sin + height * cos));
  const maxW = width * fit, maxH = height * fit;
  const cx0 = width / 2, cy0 = height / 2;
  let frame: Frame = { angle, cx: cx0, cy: cy0, w: maxW, h: maxH };

  if (s.crop && a.garmentFound && a.garment) {
    const g = a.garment;
    // Coins du vêtement, ramenés dans le repère redressé.
    const t = (-angle * Math.PI) / 180;
    const pts = [
      [g.x, g.y],
      [g.x + g.w, g.y],
      [g.x, g.y + g.h],
      [g.x + g.w, g.y + g.h],
    ].map(([x, y]) => {
      const dx = x * width - cx0, dy = y * height - cy0;
      return [cx0 + dx * Math.cos(t) - dy * Math.sin(t), cy0 + dx * Math.sin(t) + dy * Math.cos(t)];
    });
    const minX = Math.min(...pts.map((p) => p[0])), maxX = Math.max(...pts.map((p) => p[0]));
    const minY = Math.min(...pts.map((p) => p[1])), maxY = Math.max(...pts.map((p) => p[1]));
    const margin = 0.12 * Math.max(maxX - minX, maxY - minY);
    let w = maxX - minX + 2 * margin;
    let h = maxY - minY + 2 * margin;
    const ratio = width / height;
    if (w / h < ratio) w = h * ratio;
    else h = w / ratio;
    w = Math.min(w, maxW);
    h = Math.min(h, maxH);
    // Recentrer dans la zone permise.
    const cx = clamp((minX + maxX) / 2, cx0 - (maxW - w) / 2, cx0 + (maxW - w) / 2);
    const cy = clamp((minY + maxY) / 2, cy0 - (maxH - h) / 2, cy0 + (maxH - h) / 2);
    // Recadrer de moins de 8 % ne vaut pas la perte de pixels.
    if ((w * h) / (maxW * maxH) < 0.92) frame = { angle, cx, cy, w, h };
  }
  return frame;
}

// --------------------------------------------------------------- rendu

function sampleMask(a: RetouchAnalysis, u: number, v: number): number {
  const x = clamp(u * a.maskWidth - 0.5, 0, a.maskWidth - 1);
  const y = clamp(v * a.maskHeight - 0.5, 0, a.maskHeight - 1);
  const x0 = Math.floor(x), y0 = Math.floor(y);
  const x1 = Math.min(x0 + 1, a.maskWidth - 1), y1 = Math.min(y0 + 1, a.maskHeight - 1);
  const fx = x - x0, fy = y - y0;
  const m = a.mask;
  const W = a.maskWidth;
  return (m[y0 * W + x0] * (1 - fx) + m[y0 * W + x1] * fx) * (1 - fy) + (m[y1 * W + x0] * (1 - fx) + m[y1 * W + x1] * fx) * fy;
}

function sampleCalm(a: RetouchAnalysis, u: number, v: number, out: number[]) {
  const x = clamp(u * a.maskWidth - 0.5, 0, a.maskWidth - 1);
  const y = clamp(v * a.maskHeight - 0.5, 0, a.maskHeight - 1);
  const x0 = Math.floor(x), y0 = Math.floor(y);
  const x1 = Math.min(x0 + 1, a.maskWidth - 1), y1 = Math.min(y0 + 1, a.maskHeight - 1);
  const fx = x - x0, fy = y - y0;
  const W = a.maskWidth;
  for (let c = 0; c < 3; c++) {
    const p = (i: number) => a.calm[i * 3 + c];
    out[c] = (p(y0 * W + x0) * (1 - fx) + p(y0 * W + x1) * fx) * (1 - fy) + (p(y1 * W + x0) * (1 - fx) + p(y1 * W + x1) * fx) * fy;
  }
}

/** Part du fond remplacée par sa version adoucie, à intensité 100 %. */
const BACKGROUND_STRENGTH = 0.6;

/** Produit l'image retouchée. `src` est l'original, jamais modifié. */
export function render(src: Pixels, a: RetouchAnalysis, s: RetouchSettings): Pixels {
  const frame = frameFor(src.width, src.height, a, s);
  const W = Math.max(1, Math.round(frame.w));
  const H = Math.max(1, Math.round(frame.h));
  const out = new Uint8ClampedArray(W * H * 4);
  const k = clamp(s.intensity, 0, 1);

  // Courbe dosée par l'intensité, puis gains de couleur, réunis en 3 tables.
  const luts = [0, 1, 2].map((c) => {
    const t = new Uint8ClampedArray(256);
    const gain = s.color ? 1 + (a.gains[c] - 1) * k : 1;
    for (let v = 0; v < 256; v++) {
      const g = v * gain;
      const lv = clamp(g, 0, 255);
      const curved = s.light ? lv + (interp(a.levels, lv) - lv) * k : lv;
      t[v] = Math.round(curved);
    }
    return t;
  });
  const bg = s.background && a.garmentFound ? BACKGROUND_STRENGTH * k : 0;

  const t = (frame.angle * Math.PI) / 180;
  const cos = Math.cos(t), sin = Math.sin(t);
  const cx0 = src.width / 2, cy0 = src.height / 2;
  const calm = [0, 0, 0];
  const sw = src.width, sh = src.height, sd = src.data;

  for (let oy = 0; oy < H; oy++) {
    for (let ox = 0; ox < W; ox++) {
      // Point du repère redressé → point de l'original.
      const rx = frame.cx - frame.w / 2 + ox + 0.5 - cx0;
      const ry = frame.cy - frame.h / 2 + oy + 0.5 - cy0;
      const x = clamp(cx0 + rx * cos - ry * sin - 0.5, 0, sw - 1);
      const y = clamp(cy0 + rx * sin + ry * cos - 0.5, 0, sh - 1);
      const x0 = Math.floor(x), y0 = Math.floor(y);
      const x1 = Math.min(x0 + 1, sw - 1), y1 = Math.min(y0 + 1, sh - 1);
      const fx = x - x0, fy = y - y0;
      const i00 = (y0 * sw + x0) * 4, i01 = (y0 * sw + x1) * 4, i10 = (y1 * sw + x0) * 4, i11 = (y1 * sw + x1) * 4;
      const o = (oy * W + ox) * 4;
      const m = bg ? sampleMask(a, (x + 0.5) / sw, (y + 0.5) / sh) * bg : 0;
      if (m > 0.001) sampleCalm(a, (x + 0.5) / sw, (y + 0.5) / sh, calm);
      for (let c = 0; c < 3; c++) {
        let v = (sd[i00 + c] * (1 - fx) + sd[i01 + c] * fx) * (1 - fy) + (sd[i10 + c] * (1 - fx) + sd[i11 + c] * fx) * fy;
        if (m > 0.001) v = v + (calm[c] - v) * m;
        out[o + c] = luts[c][v < 0 ? 0 : v > 255 ? 255 : Math.round(v)];
      }
      out[o + 3] = 255;
    }
  }
  return { width: W, height: H, data: out };
}

function interp(lut: Uint8Array, v: number): number {
  const i = Math.floor(v);
  if (i >= 255) return lut[255];
  return lut[i] + (lut[i + 1] - lut[i]) * (v - i);
}

/** Vrai si les réglages ne changent rien à la photo. */
export function isNoop(a: RetouchAnalysis, s: RetouchSettings): boolean {
  const angle = s.straighten ? (s.angle ?? a.angle) : 0;
  return s.intensity === 0 && !angle && !(s.crop && a.garmentFound);
}

/** Une ligne par réglage, en mots simples, pour l'écran de retouche. */
export const SETTING_HELP: Record<"light" | "color" | "straighten" | "crop" | "background" | "intensity", string> = {
  light: "Débouche les ombres et rend leur éclat aux blancs ternes, sans brûler les zones claires.",
  color: "Retire la teinte jaune ou bleue de la lampe, en se réglant sur ce qui est blanc dans la photo.",
  straighten: "Remet droits les bords du vêtement quand le téléphone était un peu penché.",
  crop: "Resserre autour du vêtement en gardant une marge et le même format de photo.",
  background: "Estompe le veinage et les taches du fond, sans détourer ni toucher au vêtement.",
  intensity: "Dose de la lumière, de la couleur et du fond : à 0 %, la photo reste comme prise.",
};
