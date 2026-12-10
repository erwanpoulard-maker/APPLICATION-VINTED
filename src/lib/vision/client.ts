import { blobToBase64 } from "@/lib/photos/decode";
import { newGroupKey, type EditableGroup } from "@/lib/photos/group-edit";
import { nextChunkStart, reconcileSegments, settledSegments, VISION_CHUNK_SIZE } from "./segments";
import type { PhotoView, Rotation, VisionErrorCode, VisionResponse, VisionSegment } from "./types";

/**
 * Côté navigateur : envoie la séance par lots à /api/vision/regrouper et
 * reconstitue les vêtements. Le dernier vêtement de chaque lot est réanalysé
 * avec le lot suivant pour ne jamais couper un vêtement en deux.
 */

export interface VisionPhoto {
  id: string;
  takenAt: string | null;
  analysis: Blob;
}

export class VisionError extends Error {
  constructor(
    public code: VisionErrorCode,
    message: string,
  ) {
    super(message);
  }
}

export interface VisionResult {
  groups: EditableGroup[];
  offTopic: string[];
  /** Photos à remettre à l'endroit, selon l'analyse (en degrés, sens horaire). */
  rotations: Record<string, Exclude<Rotation, 0>>;
}

export async function runVision(
  photos: VisionPhoto[],
  options: { expectedGarments?: number; defaultBrand?: string; onProgress?: (done: number, total: number) => void; signal?: AbortSignal } = {},
): Promise<VisionResult> {
  const segments: VisionSegment[] = [];
  const offTopic = new Set<number>();
  let start = 0;
  while (start < photos.length) {
    options.onProgress?.(start, photos.length);
    const end = Math.min(start + VISION_CHUNK_SIZE, photos.length);
    const slice = photos.slice(start, end);
    const body = {
      photos: await Promise.all(
        slice.map(async (p, i) => ({ index: start + i, takenAt: p.takenAt, jpegBase64: await blobToBase64(p.analysis) })),
      ),
      // Le nombre annoncé ne vaut que pour la séance entière, donc seulement s'il n'y a qu'un lot.
      expectedGarments: start === 0 && end === photos.length ? options.expectedGarments : undefined,
      defaultBrand: options.defaultBrand?.trim() || undefined,
    };
    const response = await fetch("/api/vision/regrouper", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
      signal: options.signal,
    });
    const json = (await response.json().catch(() => null)) as (VisionResponse & { error?: { code: VisionErrorCode; message: string } }) | null;
    if (!response.ok || !json || json.error) {
      throw new VisionError(json?.error?.code ?? "erreur_modele", json?.error?.message ?? "Le service d’analyse ne répond pas.");
    }
    const next = nextChunkStart(start, end, photos.length, json.segments);
    segments.push(...settledSegments(json.segments, next));
    for (const i of json.offTopic) if (next == null || i < next) offTopic.add(i);
    start = next ?? photos.length;
  }
  options.onProgress?.(photos.length, photos.length);

  // Recolle les vêtements coupés en deux (gros plans isolés, lots séparés),
  // et ramène au nombre annoncé quand la personne l'a donné.
  const times = photos.map((p) => (p.takenAt ? Date.parse(p.takenAt) : null)).map((t) => (t != null && Number.isFinite(t) ? t : null));
  const merged = reconcileSegments(segments, times, options.expectedGarments);

  const rotations: VisionResult["rotations"] = {};
  for (const s of merged) s.rotations?.forEach((r, k) => r && (rotations[photos[s.indices[k]].id] = r));
  const brand = options.defaultBrand?.trim() || null;

  return {
    rotations,
    groups: merged.map((s) => {
      const views: Record<string, PhotoView> = {};
      s.indices.forEach((i, k) => (views[photos[i].id] = s.views[k] ?? "detail"));
      return {
        key: newGroupKey(),
        photoIds: s.indices.map((i) => photos[i].id),
        confidence: s.confidence,
        source: "vision" as const,
        info: brand && !s.info.brand ? { ...s.info, brand } : s.info,
        views,
        notes: s.warnings,
      };
    }),
    offTopic: [...offTopic].sort((a, b) => a - b).map((i) => photos[i].id),
  };
}
