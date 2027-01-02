import { blobToBase64 } from "@/lib/photos/decode";
import { newGroupKey, principaleDabord, type EditableGroup } from "@/lib/photos/group-edit";
import { finDuLot, nextChunkStart, reconcileSegments, reunirMemesNumeros, settledSegments } from "./segments";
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

/** Un raté passager : réseau du téléphone, service saturé. */
const PASSAGER = [429, 500, 502];

/** Envoie un lot. Un raté passager ne renvoie pas la personne au tri à la main : on redemande une fois. */
async function demander(corps: string, signal?: AbortSignal): Promise<VisionResponse> {
  for (let essai = 1; ; essai++) {
    const response = await fetch("/api/vision/regrouper", { method: "POST", headers: { "content-type": "application/json" }, body: corps, signal }).catch(() => null);
    if (signal?.aborted) throw signal.reason;
    const json = (await response?.json().catch(() => null)) as (VisionResponse & { error?: { code: VisionErrorCode; message: string } }) | null | undefined;
    if (response?.ok && json && !json.error) return json;
    if (essai === 2 || (response && !PASSAGER.includes(response.status))) {
      throw new VisionError(json?.error?.code ?? "erreur_modele", json?.error?.message ?? "Le service d’analyse ne répond pas.");
    }
    await new Promise((r) => setTimeout(r, response?.status === 429 ? 5000 : 1500));
    if (signal?.aborted) throw signal.reason;
  }
}

export async function runVision(
  photos: VisionPhoto[],
  options: { expectedGarments?: number; defaultBrand?: string; onProgress?: (done: number, total: number) => void; signal?: AbortSignal } = {},
): Promise<VisionResult> {
  const segments: VisionSegment[] = [];
  const offTopic = new Set<number>();
  let start = 0;
  for (let lot = 0; start < photos.length; lot++) {
    options.onProgress?.(start, photos.length);
    const end = finDuLot(photos.map((p) => p.analysis.size), start);
    const slice = photos.slice(start, end);
    const body = {
      photos: await Promise.all(
        slice.map(async (p, i) => ({ index: start + i, takenAt: p.takenAt, jpegBase64: await blobToBase64(p.analysis) })),
      ),
      // Le nombre annoncé ne vaut que pour la séance entière, donc seulement s'il n'y a qu'un lot.
      expectedGarments: start === 0 && end === photos.length ? options.expectedGarments : undefined,
      defaultBrand: options.defaultBrand?.trim() || undefined,
    };
    const reponse = await demander(JSON.stringify(body), options.signal);
    // Chaque lot renumérote ses vêtements à partir de 1 : le 1 d'ici n'est pas celui du lot d'avant.
    const ici = (n: number | null | undefined) => (n ? lot * 1000 + n : null);
    const trouves = reunirMemesNumeros(reponse.segments.map((s) => ({ ...s, garment: ici(s.garment) ?? undefined, maybeSameAs: ici(s.maybeSameAs) })));
    const next = nextChunkStart(start, end, photos.length, trouves);
    segments.push(...settledSegments(trouves, next));
    for (const i of reponse.offTopic) if (next == null || i < next) offTopic.add(i);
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
      return principaleDabord({
        key: newGroupKey(),
        photoIds: s.indices.map((i) => photos[i].id),
        confidence: s.confidence,
        source: "vision" as const,
        info: brand && !s.info.brand ? { ...s.info, brand } : s.info,
        views,
        notes: s.warnings,
      });
    }),
    offTopic: [...offTopic].sort((a, b) => a - b).map((i) => photos[i].id),
  };
}
