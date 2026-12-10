import { describe, expect, it } from "vitest";
import type { PhotoView, VisionSegment } from "./types";
import { attachMeasurePhotos, buildSegments, nextChunkStart, reconcileSegments, settledSegments, type RawGarment, type RawVisionOutput } from "./segments";

const garment = (n: number, extra: Partial<RawGarment> = {}): RawGarment => ({
  garment: n,
  type: "t-shirt",
  audience: null,
  color: "noir",
  brand: null,
  size: null,
  material: null,
  distinctive: null,
  defects: [],
  confidence: 0.9,
  ...extra,
});

describe("buildSegments", () => {
  it("regroupe par vêtement en suivant l'ordre chronologique", () => {
    // Cas réel : t-shirt Bisbee de 3 photos coincé entre deux autres vêtements,
    // avec des écarts de temps trompeurs. Seule la vision les sépare bien.
    const raw: RawVisionOutput = {
      photos: [
        { index: 0, garment: 1, view: "ensemble" },
        { index: 1, garment: 1, view: "etiquette_marque" },
        { index: 2, garment: 2, view: "ensemble" },
        { index: 3, garment: 2, view: "dos" },
        { index: 4, garment: 2, view: "etiquette_taille" },
        { index: 5, garment: 3, view: "ensemble" },
        { index: 6, garment: 3, view: "etiquette_composition" },
      ],
      garments: [garment(1), garment(2, { brand: "Bisbee", size: "M", color: "vert" }), garment(3, { type: "maillot de bain" })],
    };
    const r = buildSegments([0, 1, 2, 3, 4, 5, 6], raw);
    expect(r.segments.map((s) => s.indices)).toEqual([[0, 1], [2, 3, 4], [5, 6]]);
    expect(r.segments[1].info).toMatchObject({ brand: "Bisbee", size: "M", color: "vert" });
    expect(r.segments[2].info.type).toBe("maillot de bain");
    expect(r.offTopic).toEqual([]);
  });

  it("propose à la corbeille les photos hors sujet sans couper le vêtement", () => {
    const r = buildSegments([0, 1, 2], {
      photos: [
        { index: 0, garment: 1, view: "ensemble" },
        { index: 1, garment: 0, view: "hors_sujet" },
        { index: 2, garment: 1, view: "etiquette_taille" },
      ],
      garments: [garment(1)],
    });
    expect(r.segments.map((s) => s.indices)).toEqual([[0, 2]]);
    expect(r.offTopic).toEqual([1]);
  });

  it("rattache une photo oubliée par le modèle à la série en cours, confiance abaissée", () => {
    const r = buildSegments([0, 1, 2], {
      photos: [
        { index: 0, garment: 1, view: "ensemble" },
        { index: 2, garment: 1, view: "dos" },
      ],
      garments: [garment(1)],
    });
    expect(r.segments[0].indices).toEqual([0, 1, 2]);
    expect(r.segments[0].confidence).toBeLessThanOrEqual(0.5);
  });

  it("garde l'ordre chronologique si le modèle revient à un vêtement déjà vu, et le signale", () => {
    const r = buildSegments([0, 1, 2, 3], {
      photos: [
        { index: 0, garment: 1, view: "ensemble" },
        { index: 1, garment: 2, view: "ensemble" },
        { index: 2, garment: 1, view: "etiquette_taille" },
        { index: 3, garment: 1, view: "detail" },
      ],
      garments: [garment(1), garment(2)],
    });
    expect(r.segments.map((s) => s.indices)).toEqual([[0], [1], [2, 3]]);
    expect(r.segments[2].confidence).toBeLessThan(0.5);
    expect(r.segments[2].warnings[0]).toMatch(/juste avant/);
  });

  it("ignore les index inventés par le modèle", () => {
    const r = buildSegments([4, 5], {
      photos: [
        { index: 4, garment: 1, view: "ensemble" },
        { index: 5, garment: 1, view: "dos" },
        { index: 99, garment: 2, view: "dos" },
      ],
      garments: [garment(1)],
    });
    expect(r.segments).toHaveLength(1);
  });
});

describe("découpage des grandes séances", () => {
  const seg = (indices: number[]) => ({ indices, views: [], info: { type: "x", audience: null, color: null, brand: null, size: null, material: null, distinctive: null, defects: [] }, confidence: 1, warnings: [] });

  it("réanalyse le dernier vêtement d'un lot au début du lot suivant", () => {
    const segments = [seg([0, 1, 2]), seg([3, 4]), seg([5, 6, 7])];
    const next = nextChunkStart(0, 8, 20, segments);
    expect(next).toBe(5);
    expect(settledSegments(segments, next).map((s) => s.indices)).toEqual([[0, 1, 2], [3, 4]]);
  });

  it("s'arrête au dernier lot", () => {
    expect(nextChunkStart(16, 20, 20, [seg([16, 17])])).toBeNull();
  });

  it("avance même si un seul vêtement couvre tout le lot", () => {
    expect(nextChunkStart(0, 8, 20, [seg([0, 1, 2, 3, 4, 5, 6, 7])])).toBe(8);
  });
});

describe("recollage des vêtements coupés en deux", () => {
  const info = (over: Record<string, unknown> = {}) => ({ type: "t-shirt", audience: null, color: "vert", brand: null, size: null, material: null, distinctive: null, defects: [], ...over });
  const seg = (indices: number[], views: string[], over: Record<string, unknown> = {}) =>
    ({ indices, views, info: info(over), confidence: 0.9, warnings: [] }) as never;
  const times = Array.from({ length: 20 }, (_, i) => i * 15_000);

  it("recolle un groupe d'étiquettes seules au vêtement d'avant", () => {
    const r = reconcileSegments([seg([0, 1, 2], ["ensemble", "dos", "porte"]), seg([3, 4], ["etiquette_marque", "etiquette_taille"], { color: null, brand: "Bisbee" })], times);
    expect(r.map((s) => s.indices)).toEqual([[0, 1, 2, 3, 4]]);
    expect(r[0].info.brand).toBe("Bisbee");
    expect(r[0].warnings).toContain("regroupé automatiquement : vérifiez");
  });

  it("laisse séparés deux vêtements semblables bien photographiés", () => {
    const r = reconcileSegments([seg([0, 1, 2], ["ensemble", "dos", "etiquette_taille"]), seg([3, 4, 5], ["ensemble", "dos", "etiquette_taille"])], times);
    expect(r).toHaveLength(2);
  });

  it("ne recolle jamais deux marques ou deux tailles différentes", () => {
    const r = reconcileSegments([seg([0, 1], ["ensemble", "dos"], { size: "M" }), seg([2], ["etiquette_taille"], { size: "L" })], times);
    expect(r).toHaveLength(2);
  });

  it("avec le nombre de vêtements annoncé, recolle les plus ressemblants jusqu'à ce nombre", () => {
    const r = reconcileSegments(
      [
        seg([0, 1], ["ensemble", "dos"], { type: "t-shirt", color: "vert" }),
        seg([2, 3], ["ensemble", "dos"], { type: "t-shirt", color: "vert" }),
        seg([4, 5], ["ensemble", "dos"], { type: "maillot de bain", color: "rose" }),
        seg([6, 7], ["ensemble", "detail"], { type: "maillot de bain", color: "rose" }),
        seg([8, 9], ["ensemble", "dos"], { type: "jean", color: "bleu" }),
      ],
      times,
      3,
    );
    expect(r.map((s) => s.indices)).toEqual([[0, 1, 2, 3], [4, 5, 6, 7], [8, 9]]);
  });
});

describe("photos de mesure", () => {
  const seg = (indices: number[], views: PhotoView[], type = "jean"): VisionSegment => ({
    indices,
    views,
    info: { type, audience: null, color: "bleu", brand: null, size: null, material: null, distinctive: null, defects: [] },
    confidence: 0.9,
    warnings: [],
  });

  it("rend au vêtement précédent les gros plans de mesure en tête de groupe", () => {
    const out = attachMeasurePhotos([seg([0, 1], ["ensemble", "dos"]), seg([2, 3, 4, 5], ["mesure", "mesure", "ensemble", "dos"], "pull")]);
    expect(out.map((s) => s.indices)).toEqual([[0, 1, 2, 3], [4, 5]]);
    expect(out[1].info.type).toBe("pull");
  });

  it("un groupe fait seulement de mesures disparaît dans le précédent", () => {
    const out = attachMeasurePhotos([seg([0, 1], ["ensemble", "dos"]), seg([2, 3], ["mesure", "mesure"], "short")]);
    expect(out).toHaveLength(1);
    expect(out[0].indices).toEqual([0, 1, 2, 3]);
  });
});
