import { stripFiller } from "@/lib/text/filler";
import type { GarmentInfo, PhotoView, Rotation, VisionResponse, VisionSegment } from "./types";

/**
 * Transforme la réponse brute du modèle en vêtements utilisables.
 *
 * Règles (le modèle peut se tromper, on ne lui fait pas confiance aveuglément) :
 * - Les photos sont prises vêtement après vêtement : un vêtement = une suite
 *   CONTINUE de photos. Si le modèle rattache une photo isolée à un vêtement vu
 *   plus tôt, on la laisse à sa place chronologique et on le signale.
 * - Une photo oubliée par le modèle rejoint le vêtement de la photo précédente,
 *   avec une confiance abaissée.
 * - Les photos « hors sujet » sont proposées à la corbeille, jamais supprimées.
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
  const seenGarments = new Set<number>();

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
    const segment = {
      garment: label.garment,
      indices: [index],
      views: [label.view],
      rotations: [toRotation(label.rotation)],
      info: g ? toInfo(g) : { ...EMPTY_INFO },
      confidence: g ? clamp01(g.confidence) : 0.4,
      warnings: [] as string[],
    };
    if (seenGarments.has(label.garment)) {
      // Le même vêtement revient après un autre : à vérifier à la main.
      segment.confidence = Math.min(segment.confidence, 0.45);
      segment.warnings.push("ressemble à un vêtement photographié juste avant");
    }
    seenGarments.add(label.garment);
    segments.push(segment);
  }

  // Un vêtement réduit à une photo est presque toujours une erreur de découpage.
  for (const s of segments) {
    if (s.indices.length === 1) {
      s.confidence = Math.min(s.confidence, 0.5);
      pushOnce(s.warnings, "une seule photo");
    }
  }

  return {
    segments: segments.map((s) => ({ indices: s.indices, views: s.views, rotations: s.rotations, info: s.info, confidence: s.confidence, warnings: s.warnings })),
    offTopic,
  };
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

/** Nombre de photos envoyées par appel (taille de la requête < 4 Mo). */
export const VISION_CHUNK_SIZE = 24;

/**
 * Découpage d'une grande séance en appels successifs.
 * Le dernier vêtement d'un lot peut continuer dans le lot suivant : on le
 * réanalyse donc au début du lot suivant au lieu de le couper en deux.
 * Retourne l'index de départ du prochain lot, ou null si c'est fini.
 */
export function nextChunkStart(chunkStart: number, chunkEnd: number, total: number, segments: VisionSegment[]): number | null {
  if (chunkEnd >= total) return null;
  const last = segments.at(-1);
  if (!last || segments.length < 2) return chunkEnd; // un seul vêtement sur tout le lot : on avance quand même
  const restart = last.indices[0];
  return restart > chunkStart ? restart : chunkEnd;
}

/** Garde les vêtements définitifs d'un lot (tous sauf le dernier, réanalysé ensuite). */
export function settledSegments(segments: VisionSegment[], next: number | null): VisionSegment[] {
  if (next == null) return segments;
  const last = segments.at(-1);
  if (last && last.indices[0] === next) return segments.slice(0, -1);
  return segments;
}

// ---------------------------------------------------------------------------
// Fusion des vêtements coupés en deux
//
// Constaté à l'usage : le modèle a tendance à créer un nouveau vêtement pour
// un gros plan (étiquette, détail) ou un autre angle du même vêtement
// (9 vêtements proposés pour 5 réels). On recolle donc les voisins
// compatibles : même type ou même couleur, pas de marque ni de taille
// contradictoires, peu de temps entre les deux.
// ---------------------------------------------------------------------------

const CLOSE_UP: PhotoView[] = ["etiquette_marque", "etiquette_taille", "etiquette_composition", "detail", "defaut", "mesure"];
const firstWord = (s: string | null | undefined) => (s ?? "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").split(/[\s-]+/)[0] ?? "";
const norm = (s: string | null | undefined) => (s ?? "").toLowerCase().replace(/[^a-z0-9]/g, "");

/** Score de ressemblance entre deux vêtements voisins ; -Infinity = incompatibles. */
export function mergeScore(a: VisionSegment, b: VisionSegment, gapSeconds: number | null): number {
  if (a.info.brand && b.info.brand && norm(a.info.brand) !== norm(b.info.brand)) return -Infinity;
  if (a.info.size && b.info.size && norm(a.info.size) !== norm(b.info.size)) return -Infinity;
  let score = 0;
  if (firstWord(a.info.type) && firstWord(a.info.type) === firstWord(b.info.type)) score += 2;
  if (firstWord(a.info.color) && firstWord(a.info.color) === firstWord(b.info.color)) score += 2;
  // Un groupe fait seulement de gros plans complète presque toujours le vêtement d'avant.
  if (b.views.length > 0 && b.views.every((v) => CLOSE_UP.includes(v))) score += 3;
  if (a.indices.length === 1 || b.indices.length === 1) score += 1;
  if (gapSeconds != null) {
    if (gapSeconds <= 40) score += 1;
    else if (gapSeconds > 120) score -= 2;
  }
  return score;
}

function mergeTwo(a: VisionSegment, b: VisionSegment): VisionSegment {
  const pick = <K extends keyof GarmentInfo>(k: K) => (a.info[k] ?? b.info[k]) as GarmentInfo[K];
  return {
    indices: [...a.indices, ...b.indices],
    views: [...a.views, ...b.views],
    rotations: [...(a.rotations ?? a.indices.map(() => 0 as Rotation)), ...(b.rotations ?? b.indices.map(() => 0 as Rotation))],
    info: {
      type: a.info.type !== "vêtement" ? a.info.type : b.info.type,
      audience: pick("audience"),
      color: pick("color"),
      brand: pick("brand"),
      size: pick("size"),
      material: pick("material"),
      distinctive: pick("distinctive"),
      defects: [...new Set([...a.info.defects, ...b.info.defects])],
      title: pick("title"),
      details: pick("details"),
    },
    confidence: Math.min(a.confidence, b.confidence, 0.8),
    warnings: [...new Set([...a.warnings.filter((w) => w !== "une seule photo"), ...b.warnings.filter((w) => w !== "une seule photo"), "regroupé automatiquement : vérifiez"])],
  };
}

/** Seuil au-delà duquel deux voisins sont recollés sans qu'on connaisse le nombre de vêtements. */
export const AUTO_MERGE_SCORE = 4;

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
    const rot = (s: VisionSegment) => s.rotations ?? s.indices.map(() => 0 as Rotation);
    out[out.length - 1] = {
      ...prev,
      indices: [...prev.indices, ...seg.indices.slice(0, lead)],
      views: [...prev.views, ...seg.views.slice(0, lead)],
      rotations: [...rot(prev), ...rot(seg).slice(0, lead)],
    };
    if (lead < seg.indices.length) {
      out.push({ ...seg, indices: seg.indices.slice(lead), views: seg.views.slice(lead), rotations: rot(seg).slice(lead) });
    }
  }
  return out;
}

/**
 * Recolle les vêtements voisins coupés à tort.
 * - Sans nombre annoncé : fusion des paires au score ≥ AUTO_MERGE_SCORE.
 * - Avec le nombre de vêtements annoncé : fusion des paires les plus
 *   ressemblantes jusqu'à atteindre ce nombre (jamais deux vêtements incompatibles).
 * `times` donne l'heure (ms) de chaque photo par index, pour les écarts.
 */
export function reconcileSegments(segments: VisionSegment[], times: (number | null)[], expected?: number): VisionSegment[] {
  let list = attachMeasurePhotos(segments);
  const gap = (a: VisionSegment, b: VisionSegment) => {
    const t1 = times[a.indices.at(-1)!];
    const t2 = times[b.indices[0]];
    return t1 != null && t2 != null ? (t2 - t1) / 1000 : null;
  };
  for (;;) {
    let best = -1;
    let bestScore = -Infinity;
    for (let i = 0; i < list.length - 1; i++) {
      // Sans nombre annoncé, on ne recolle qu'un groupe « incomplet » (gros plans
      // seuls ou photo seule) : deux t-shirts noirs bien photographiés restent séparés.
      const partial =
        list[i + 1].views.every((v) => CLOSE_UP.includes(v)) || list[i].indices.length === 1 || list[i + 1].indices.length === 1;
      if (expected == null && !partial) continue;
      const sc = mergeScore(list[i], list[i + 1], gap(list[i], list[i + 1]));
      if (sc > bestScore) {
        bestScore = sc;
        best = i;
      }
    }
    if (best < 0 || bestScore === -Infinity) break;
    const tooMany = expected != null && list.length > expected;
    if (!tooMany && (expected != null || bestScore < AUTO_MERGE_SCORE)) break;
    list = [...list.slice(0, best), mergeTwo(list[best], list[best + 1]), ...list.slice(best + 2)];
  }
  return list;
}
