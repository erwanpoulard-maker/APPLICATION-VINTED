import type { GarmentInfo, PhotoView, VisionResponse, VisionSegment } from "./types";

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

const clamp01 = (n: number) => (Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : 0.5);

export function buildSegments(sentIndices: number[], raw: RawVisionOutput): VisionResponse {
  const sorted = [...sentIndices].sort((a, b) => a - b);
  const labelByIndex = new Map<number, RawPhotoLabel>();
  for (const p of raw.photos) if (sorted.includes(p.index) && !labelByIndex.has(p.index)) labelByIndex.set(p.index, p);
  const garmentByNumber = new Map(raw.garments.map((g) => [g.garment, g]));

  const offTopic: number[] = [];
  const segments: (VisionSegment & { garment: number })[] = [];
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
        current.confidence = Math.min(current.confidence, 0.5);
        pushOnce(current.warnings, "une photo n’a pas été analysée, rattachée par sa date");
      } else {
        segments.push({ garment: -1, indices: [index], views: ["detail"], info: { ...EMPTY_INFO }, confidence: 0.3, warnings: ["photo non analysée"] });
      }
      continue;
    }

    if (current && current.garment === label.garment) {
      current.indices.push(index);
      current.views.push(label.view);
      continue;
    }

    const g = garmentByNumber.get(label.garment);
    const segment = {
      garment: label.garment,
      indices: [index],
      views: [label.view],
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

  return { segments: segments.map((s) => ({ indices: s.indices, views: s.views, info: s.info, confidence: s.confidence, warnings: s.warnings })), offTopic };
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
