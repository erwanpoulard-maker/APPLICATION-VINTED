import { stripFiller } from "@/lib/text/filler";
import { completer, ressemblance, seContredisent } from "./ressemblance";
import type { GarmentInfo, PhotoView, Rotation, VisionResponse, VisionSegment } from "./types";

/**
 * Transforme la réponse brute du modèle en vêtements utilisables.
 *
 * 1. `buildSegments` (serveur) : des suites de photos portant le même numéro.
 *    Une photo oubliée par le modèle rejoint la photo précédente, une photo
 *    « hors sujet » est proposée à la corbeille, jamais supprimée.
 * 2. `reconcileSegments` (navigateur) : le modèle coupe parfois un vêtement en
 *    deux, on recolle les morceaux qui se ressemblent.
 */

export interface RawPhotoLabel {
  index: number;
  /** Numéro de vêtement attribué par le modèle (1, 2, 3…), 0 = hors sujet. */
  garment: number;
  view: PhotoView;
  /** Rotation pour remettre la photo à l'endroit (« 0 », « 90 », « 180 », « 270 »). */
  rotation?: "0" | "90" | "180" | "270";
}

export interface RawGarment extends GarmentInfo {
  garment: number;
  confidence: number;
  maybeSameAs?: number | null;
}

export interface RawVisionOutput {
  photos: RawPhotoLabel[];
  garments: RawGarment[];
}

const EMPTY_INFO: GarmentInfo = {
  type: "vêtement",
  audience: null,
  color: null,
  brand: null,
  size: null,
  material: null,
  distinctive: null,
  defects: [],
};

const toRotation = (r: RawPhotoLabel["rotation"]): Rotation => (r === "90" ? 90 : r === "180" ? 180 : r === "270" ? 270 : 0);

const clamp01 = (n: number) => (Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : 0.5);

export function buildSegments(sentIndices: number[], raw: RawVisionOutput): VisionResponse {
  const sorted = [...sentIndices].sort((a, b) => a - b);
  const labelByIndex = new Map<number, RawPhotoLabel>();
  for (const p of raw.photos) if (sorted.includes(p.index) && !labelByIndex.has(p.index)) labelByIndex.set(p.index, p);
  const garmentByNumber = new Map(raw.garments.map((g) => [g.garment, g]));

  const offTopic: number[] = [];
  const segments: (VisionSegment & { garment: number; rotations: Rotation[] })[] = [];

  for (const index of sorted) {
    const label = labelByIndex.get(index);
    const current = segments.at(-1);

    if (label && (label.garment === 0 || label.view === "hors_sujet")) {
      offTopic.push(index);
      continue;
    }

    if (!label) {
      // Oubliée par le modèle : on la rattache à la série en cours.
      if (current) {
        current.indices.push(index);
        current.views.push("detail");
        current.rotations.push(0);
        current.confidence = Math.min(current.confidence, 0.5);
        pushOnce(current.warnings, "une photo n’a pas été analysée, rattachée par sa date");
      } else {
        segments.push({ garment: -1, indices: [index], views: ["detail"], rotations: [0], info: { ...EMPTY_INFO }, confidence: 0.3, warnings: ["photo non analysée"] });
      }
      continue;
    }

    if (current && current.garment === label.garment) {
      current.indices.push(index);
      current.views.push(label.view);
      current.rotations.push(toRotation(label.rotation));
      continue;
    }

    const g = garmentByNumber.get(label.garment);
    segments.push({
      garment: label.garment,
      maybeSameAs: g?.maybeSameAs && g.maybeSameAs !== label.garment ? g.maybeSameAs : null,
      indices: [index],
      views: [label.view],
      rotations: [toRotation(label.rotation)],
      info: g ? toInfo(g) : { ...EMPTY_INFO },
      confidence: g ? clamp01(g.confidence) : 0.4,
      warnings: [],
    });
  }

  return { segments, offTopic };
}

function toInfo(g: RawGarment): GarmentInfo {
  const text = (v: string | null | undefined) => (v && v.trim() !== "" ? v.trim() : null);
  return {
    type: text(g.type) ?? "vêtement",
    audience: g.audience ?? null,
    color: text(g.color),
    brand: text(g.brand),
    size: text(g.size),
    material: text(g.material),
    distinctive: text(g.distinctive),
    defects: (g.defects ?? []).map((d) => d.trim()).filter(Boolean),
    title: text(g.title),
    details: stripFiller(text(g.details)),
  };
}

function pushOnce(list: string[], value: string) {
  if (!list.includes(value)) list.push(value);
}

/** Nombre de photos envoyées par appel. */
export const VISION_CHUNK_SIZE = 24;
/** Et leur poids : l'hébergeur refuse un envoi de plus de 4,5 Mo, et le base64 ajoute un tiers. */
const POIDS_MAX = 3_000_000;

/** Fin du lot qui commence à `debut` : 24 photos, ou moins si elles sont lourdes (une maille torsadée pèse le double). */
export function finDuLot(poids: number[], debut: number): number {
  let fin = debut + 1;
  let total = poids[debut] ?? 0;
  while (fin < poids.length && fin - debut < VISION_CHUNK_SIZE && total + poids[fin] <= POIDS_MAX) total += poids[fin++];
  return fin;
}

/**
 * Découpage d'une grande séance en appels successifs.
 * Le dernier vêtement d'un lot peut continuer dans le lot suivant : on le
 * réanalyse donc au début du lot suivant au lieu de le couper en deux.
 * Retourne l'index de départ du prochain lot, ou null si c'est fini.
 */
export function nextChunkStart(chunkStart: number, chunkEnd: number, total: number, segments: VisionSegment[]): number | null {
  if (chunkEnd >= total) return null;
  if (segments.length < 2) return chunkEnd; // un seul vêtement sur tout le lot : on avance quand même
  const fin = (s: VisionSegment) => Math.max(...s.indices);
  const last = segments.reduce((a, b) => (fin(b) > fin(a) ? b : a));
  // Seulement ses photos d'après tous les autres vêtements : le reste est déjà classé.
  const autres = Math.max(...segments.filter((s) => s !== last).map(fin));
  const restart = Math.min(...last.indices.filter((i) => i > autres));
  return restart > chunkStart ? restart : chunkEnd;
}

/** Ce qui est définitif dans un lot : tout ce qui précède la reprise du lot suivant. */
export function settledSegments(segments: VisionSegment[], next: number | null): VisionSegment[] {
  if (next == null) return segments;
  return segments.flatMap((s) => {
    const garder = s.indices.map((i) => i < next);
    if (garder.every(Boolean)) return [s];
    const parmi = <T,>(l: T[]) => l.filter((_, k) => garder[k]);
    return garder.some(Boolean) ? [{ ...s, indices: parmi(s.indices), views: parmi(s.views), rotations: parmi(tours(s)) }] : [];
  });
}

// ---------------------------------------------------------------------------
// Recoller un vêtement coupé en deux
//
// Vu sur de vraies séances :
// - un cardigan plié, puis le même déplié : l'IA y voit deux cardigans ;
// - un maillot deux pièces photographié tour à tour (haut, bas, haut) : elle
//   numérote 2, 3, 2, 3 ;
// - une étiquette ou un détail en gros plan devient un vêtement à lui seul.
// ---------------------------------------------------------------------------

const CLOSE_UP: PhotoView[] = ["etiquette_marque", "etiquette_taille", "etiquette_composition", "detail", "defaut", "mesure"];
const grosPlans = (s: VisionSegment) => s.views.length > 0 && s.views.every((v) => CLOSE_UP.includes(v));
const tours = (s: VisionSegment): Rotation[] => s.rotations ?? s.indices.map(() => 0);
const designe = (a: VisionSegment, b: VisionSegment) => a.maybeSameAs != null && a.maybeSameAs === b.garment;

/** Score de ressemblance entre deux morceaux ; -Infinity = une étiquette dit que ce sont deux vêtements. */
export function mergeScore(a: VisionSegment, b: VisionSegment, gapSeconds: number | null): number {
  if (seContredisent(a.info, b.info)) return -Infinity;
  let score = ressemblance(a.info, b.info, grosPlans(a) || grosPlans(b));
  // Un groupe fait seulement de gros plans complète presque toujours le vêtement d'avant.
  if (grosPlans(b)) score += 3;
  if (a.indices.length === 1 || b.indices.length === 1) score += 1;
  if (designe(a, b) || designe(b, a)) score += 3;
  // L'heure ne dit pas grand-chose : 38 s entre deux vêtements, 6 min entre deux photos du même.
  if (gapSeconds != null) score += gapSeconds <= 40 ? 1 : gapSeconds > 1200 ? -2 : gapSeconds > 120 ? -1 : 0;
  return score;
}

/** Seuil au-delà duquel deux voisins sont recollés sans qu'on connaisse le nombre de vêtements. */
export const AUTO_MERGE_SCORE = 4;
/** Au-delà, la réunion ne fait plus de doute : inutile de demander de vérifier. */
const SUR = 5.5;
export const A_VERIFIER = "réuni par Vendia, à vérifier";

function mergeTwo(a: VisionSegment, b: VisionSegment, score: number): VisionSegment {
  // Le plus gros morceau décrit le mieux le vêtement ; l'autre complète ce qui lui manque.
  if (b.indices.length > a.indices.length && !grosPlans(b)) return mergeTwo({ ...b, garment: a.garment ?? b.garment }, { ...a, garment: undefined }, score);
  const indices = [...a.indices, ...b.indices];
  const ordre = indices.map((_, k) => k).sort((x, y) => indices[x] - indices[y]);
  const ranger = <T,>(l: T[]) => ordre.map((k) => l[k]);
  const sur = score >= SUR;
  return {
    indices: ranger(indices),
    views: ranger([...a.views, ...b.views]),
    rotations: ranger([...tours(a), ...tours(b)]),
    info: completer(a.info, b.info),
    confidence: sur ? Math.max(0.75, Math.min(a.confidence, b.confidence)) : Math.min(a.confidence, b.confidence, 0.65),
    warnings: [...new Set([...a.warnings, ...b.warnings, ...(sur ? [] : [A_VERIFIER])])],
    garment: a.garment ?? b.garment,
    maybeSameAs: a.maybeSameAs ?? b.maybeSameAs ?? null,
  };
}

/**
 * Un numéro qui revient plus loin désigne le même vêtement. Et ce que l'IA a
 * glissé entre les deux en fait presque toujours partie : le haut et le bas
 * d'un ensemble, photographiés tour à tour.
 */
export function reunirMemesNumeros(segments: VisionSegment[]): VisionSegment[] {
  const out: VisionSegment[] = [];
  const numeros = new Map<number, number>(); // numéro de l'IA → place dans `out`
  const rejoindre = (de: number, vers: number) => {
    for (const [n, i] of numeros) numeros.set(n, i === de ? vers : i > de ? i - 1 : i);
  };
  for (const s of segments) {
    const i = s.garment ? numeros.get(s.garment) : undefined;
    if (i === undefined) {
      if (s.garment) numeros.set(s.garment, out.length);
      out.push(s);
      continue;
    }
    for (let k = out.length - 1; k > i; k--) {
      if (seContredisent(out[i].info, out[k].info) || ressemblance(s.info, out[k].info) < 2) continue;
      out[i] = mergeTwo(out[i], out[k], SUR);
      out.splice(k, 1);
      rejoindre(k, i);
    }
    // Un autre vêtement reste entre les deux : c'est possible (photo oubliée), mais à regarder.
    out[i] = mergeTwo(out[i], s, i === out.length - 1 ? SUR : 0);
  }
  return out;
}

/**
 * Gros plans de mesure (mètre ruban sur le tissu) : on n'y voit ni couleur ni
 * forme, la ressemblance ne veut rien dire. Ils vont au vêtement photographié
 * juste avant, par la chronologie seule : un groupe qui COMMENCE par des
 * photos de mesure les rend au groupe précédent.
 */
export function attachMeasurePhotos(segments: VisionSegment[]): VisionSegment[] {
  const out: VisionSegment[] = [];
  for (const seg of segments) {
    const prev = out.at(-1);
    let lead = 0;
    while (lead < seg.views.length && seg.views[lead] === "mesure") lead++;
    if (!prev || lead === 0) {
      out.push(seg);
      continue;
    }
    out[out.length - 1] = {
      ...prev,
      indices: [...prev.indices, ...seg.indices.slice(0, lead)],
      views: [...prev.views, ...seg.views.slice(0, lead)],
      rotations: [...tours(prev), ...tours(seg).slice(0, lead)],
    };
    if (lead < seg.indices.length) {
      out.push({ ...seg, indices: seg.indices.slice(lead), views: seg.views.slice(lead), rotations: tours(seg).slice(lead) });
    }
  }
  return out;
}

/**
 * Recolle les vêtements coupés à tort.
 * - Sans nombre annoncé : seulement un morceau « incomplet » (photo seule ou
 *   gros plans) avec son voisin le plus ressemblant. Deux t-shirts noirs bien
 *   photographiés chacun de leur côté restent deux t-shirts.
 * - Avec le nombre de vêtements annoncé : les paires les plus ressemblantes,
 *   jusqu'à atteindre ce nombre (jamais deux étiquettes qui se contredisent).
 * `times` donne l'heure (ms) de chaque photo par index, pour les écarts.
 */
export function reconcileSegments(segments: VisionSegment[], times: (number | null)[], expected?: number): VisionSegment[] {
  let list = attachMeasurePhotos(reunirMemesNumeros(segments));
  const incomplet = (s: VisionSegment) => s.indices.length === 1 || grosPlans(s);
  const gap = (a: VisionSegment, b: VisionSegment) => {
    const t1 = times[a.indices.at(-1)!];
    const t2 = times[b.indices[0]];
    return t1 != null && t2 != null ? Math.abs(t2 - t1) / 1000 : null;
  };
  const reunir = (i: number, j: number, score: number) => {
    list = list.flatMap((s, k) => (k === j ? [] : k === i ? [mergeTwo(s, list[j], score)] : [s]));
  };
  for (;;) {
    let best = -1;
    let bestScore = -Infinity;
    for (let i = 0; i < list.length - 1; i++) {
      if (expected == null && !incomplet(list[i]) && !incomplet(list[i + 1])) continue;
      let sc = mergeScore(list[i], list[i + 1], gap(list[i], list[i + 1]));
      // L'étiquette photographiée en tout premier : elle ne peut aller qu'au vêtement d'après.
      if (i === 0 && grosPlans(list[0]) && !grosPlans(list[1])) sc += 3;
      if (sc > bestScore) {
        bestScore = sc;
        best = i;
      }
    }
    if (best < 0 || bestScore === -Infinity) break;
    const tooMany = expected != null && list.length > expected;
    if (!tooMany && (expected != null || bestScore < AUTO_MERGE_SCORE)) break;
    reunir(best, best + 1, bestScore);
  }
  // Photo encore seule : le même vêtement a pu être repris plus tard dans la séance.
  if (expected == null) {
    for (let j = 0; j < list.length; j++) {
      if (list[j].indices.length > 1) continue;
      const scores = list.map((s, i) => (i === j || s.indices.length < 2 ? -Infinity : mergeScore(s, list[j], null)));
      const i = scores.indexOf(Math.max(...scores));
      if (scores[i] < SUR + 1) continue;
      reunir(i, j, AUTO_MERGE_SCORE);
      j = -1;
    }
  }
  return list.map((s) => (s.indices.length === 1 ? { ...s, confidence: Math.min(s.confidence, 0.5), warnings: [...new Set([...s.warnings, "une seule photo"])] } : s));
}
