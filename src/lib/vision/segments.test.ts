import { describe, expect, it } from "vitest";
import type { PhotoView, VisionSegment } from "./types";
import { attachMeasurePhotos, buildSegments, finDuLot, nextChunkStart, reconcileSegments, reunirMemesNumeros, settledSegments, type RawGarment, type RawVisionOutput } from "./segments";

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

  it("garde les morceaux dans l'ordre des photos, avec le numéro donné par le modèle", () => {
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
    expect(r.segments.map((s) => s.garment)).toEqual([1, 2, 1]);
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
    expect(r[0].confidence).toBeGreaterThan(0.7);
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

/**
 * Réponses réelles de l'IA sur les photos de l'utilisateur (28 décembre 2026).
 * Avant, chacune laissait des photos de côté, à ranger à la main.
 */
describe("séances réelles", () => {
  type Ligne = [indices: number[], type: string, color: string | null, distinctive: string, vues: string, plus?: { brand?: string; size?: string; garment?: number; maybeSameAs?: number; confidence?: number }];
  const seance = (lignes: Ligne[]): VisionSegment[] =>
    lignes.map(([indices, type, color, distinctive, vues, plus = {}], i) => ({
      indices,
      views: vues.split("+") as PhotoView[],
      info: { type, color, distinctive, audience: null, brand: plus.brand ?? null, size: plus.size ?? null, material: null, defects: [] },
      confidence: plus.confidence ?? 0.9,
      warnings: [],
      garment: plus.garment ?? i + 1,
      maybeSameAs: plus.maybeSameAs ?? null,
    }));
  const heures = (...t: string[]) => t.map((h) => Date.parse(`2026-12-12T${h}Z`));
  const rangees = (s: VisionSegment[]) => s.map((g) => g.indices);

  it("cardigan torsadé, plié puis déplié : un seul vêtement", () => {
    const r = reconcileSegments(
      seance([
        [[0, 1], "cardigan", "Marine", "torsades, col montant, quatre gros boutons", "ensemble+etiquette_marque", { brand: "Tommy Hilfiger", size: "S/P" }],
        [[2], "cardigan court", "Bleu", "coupe courte, six boutons, torsades", "ensemble", { confidence: 0.5 }],
      ]),
      heures("18:51:55", "18:51:58", "18:53:09"),
    );
    expect(rangees(r)).toEqual([[0, 1, 2]]);
    expect(r[0].confidence).toBeGreaterThan(0.7);
    expect(r[0].info).toMatchObject({ type: "cardigan", color: "Marine", brand: "Tommy Hilfiger" });
  });

  it("la même photo seule va au cardigan d'avant, pas au pull côtelé d'après", () => {
    const r = reconcileSegments(
      seance([
        [[0, 1], "cardigan", "Marine", "maille torsadée, col montant, boutons", "ensemble+etiquette_marque", { brand: "Tommy Hilfiger", size: "S/P" }],
        [[2], "cardigan court", "Marine", "coupe courte, maille torsadée, cinq boutons", "ensemble", { confidence: 0.5 }],
        [[3, 4], "pull col V", "Noir", "col V avec col rabattu, maille côtelée", "ensemble+ensemble", { brand: "Tommy Jeans" }],
        [[5, 6, 7], "short de running", "Noir", "bandes réfléchissantes, logo Craft sur les côtés", "ensemble+etiquette_taille+detail", { brand: "Craft", size: "L" }],
        [[8, 9], "crop top", "Fuchsia", "imprimé Los Angeles California, cordons sur les côtés", "ensemble+etiquette_taille", { size: "XS" }],
        [[10, 11, 12], "pull", "Marine, Fuchsia", "rayures jacquard, boutons dorés sur l'épaule", "ensemble+ensemble+ensemble", { brand: "Tommy Hilfiger" }],
      ]),
      heures("18:51:55", "18:51:58", "18:53:09", "18:55:48", "18:56:54", "18:59:01", "18:59:18", "18:59:21", "19:01:19", "19:01:31", "19:08:24", "19:09:29", "19:09:30"),
    );
    expect(rangees(r)).toEqual([[0, 1, 2], [3, 4], [5, 6, 7], [8, 9], [10, 11, 12]]);
  });

  it("maillot deux pièces photographié haut, bas, haut, bas : un seul article", () => {
    const [haut, bas] = [{ brand: "Charlotte", size: "42/44", garment: 2 }, { brand: "Charlotte", garment: 3 }];
    const r = reconcileSegments(
      seance([
        [[0, 1, 2], "t-shirt", "Bleu clair", "logo BZB brodé sur la poitrine", "ensemble+ensemble+etiquette_marque", { brand: "BZB", size: "XS", garment: 1 }],
        [[3], "soutien-gorge", "Multicolore, Blanc", "imprimé pois multicolores sur fond blanc", "ensemble", haut],
        [[4], "string", "Multicolore, Blanc", "imprimé multicolore, entrejambe blanc", "detail", bas],
        [[5], "soutien-gorge", "Multicolore, Blanc", "imprimé pois multicolores sur fond blanc", "detail", haut],
        [[6, 7], "string", "Multicolore, Blanc", "imprimé multicolore, entrejambe blanc", "detail+ensemble", bas],
        [[8], "soutien-gorge", "Multicolore, Blanc", "imprimé pois multicolores sur fond blanc", "etiquette_composition", haut],
        [[9, 10, 11, 12, 13, 14], "pull col V", "Marine, Bleu", "motif argyle bleu et marine, surpiqûres turquoise", "ensemble+etiquette_composition+ensemble+defaut+dos+detail", { brand: "Tommy Hilfiger", size: "L/G", garment: 4 }],
        [[15, 16, 17], "pull col V", "Blanc", "motif losanges ajouré à petits clous dorés", "ensemble+defaut+ensemble", { brand: "Tommy Hilfiger", garment: 5 }],
        [[18, 19, 20], "pull col V", "Marine, Blanc", "motif argyle marine et blanc, filets rouges", "ensemble+ensemble+etiquette_marque", { brand: "Tommy Hilfiger", size: "L/G", garment: 6 }],
      ]),
      Array.from({ length: 21 }, (_, i) => i * 30_000),
    );
    // Les trois pulls à losanges de la même marque restent trois pulls.
    expect(rangees(r)).toEqual([[0, 1, 2], [3, 4, 5, 6, 7, 8], [9, 10, 11, 12, 13, 14], [15, 16, 17], [18, 19, 20]]);
    expect(r[1].confidence).toBeGreaterThan(0.7);
  });

  it("ne touche pas aux séances déjà bien rangées", () => {
    const lignes: Ligne[] = [
      [[0, 1, 2, 3], "pantalon slim", "Marine", "tissu texturé à micro-motif, patch cuir à l'arrière", "ensemble+dos+etiquette_marque+etiquette_taille", { brand: "Massimo Dutti", size: "USA 31 / EUR 40 / MEX 31" }],
      [[4, 5, 6], "jogging", "Marron, Beige", "motif tartan marron et crème, bas de jambe côtelé", "ensemble+etiquette_marque+etiquette_composition", { brand: "Primark", size: "M" }],
      [[7, 8], "cardigan", "Rose", "col V côtelé, boutons métalliques argentés", "ensemble+etiquette_marque", { brand: "Zara", size: "S" }],
      [[9, 10], "t-shirt manches longues", "Beige", "col rond côtelé, manches longues", "ensemble+etiquette_marque", { brand: "Primark", size: "M" }],
      [[11, 12, 13, 14, 15], "jogging", "Noir", "logo Nike x Stüssy brodé sur la jambe", "ensemble+dos+detail+detail+etiquette_taille", { brand: "Nike" }],
    ];
    expect(reconcileSegments(seance(lignes), Array.from({ length: 16 }, (_, i) => i * 12_000)).map((s) => s.indices)).toEqual(lignes.map((l) => l[0]));
  });
});

describe("taille d'un envoi", () => {
  it("24 photos au plus", () => {
    expect(finDuLot(Array(50).fill(100_000), 0)).toBe(24);
    expect(finDuLot(Array(50).fill(100_000), 40)).toBe(50);
  });
  it("moins quand elles sont lourdes, sans jamais rester sur place", () => {
    expect(finDuLot(Array(50).fill(250_000), 0)).toBe(12);
    expect(finDuLot([5_000_000, 100_000], 0)).toBe(1);
  });
});

describe("photos seules et numéros repris", () => {
  const seg = (indices: number[], garment: number, type: string, color: string, plus: Partial<VisionSegment> & { vues?: PhotoView[] } = {}): VisionSegment => ({
    indices,
    views: plus.vues ?? indices.map((_, k) => (k ? "dos" : "ensemble")),
    info: { type, color, audience: null, brand: null, size: null, material: null, distinctive: null, defects: [] },
    confidence: 0.9,
    warnings: [],
    garment,
    maybeSameAs: plus.maybeSameAs ?? null,
  });
  const times = Array.from({ length: 30 }, (_, i) => i * 20_000);
  const rangees = (s: VisionSegment[]) => s.map((g) => g.indices);

  it("une photo oubliée, reprise plus tard sous le même numéro, rejoint son vêtement, à vérifier", () => {
    const r = reconcileSegments([seg([0, 1], 1, "jean", "Bleu"), seg([2, 3], 2, "robe", "Rouge"), seg([4], 1, "jean", "Bleu")], times);
    expect(rangees(r)).toEqual([[0, 1, 4], [2, 3]]);
    expect(r[0].confidence).toBeLessThan(0.7);
  });

  it("une photo seule qui ne ressemble à rien reste un vêtement, signalé", () => {
    const r = reconcileSegments([seg([0, 1], 1, "jean", "Bleu"), seg([2], 2, "robe", "Rouge"), seg([3, 4], 3, "pull", "Vert")], times);
    expect(rangees(r)).toEqual([[0, 1], [2], [3, 4]]);
    expect(r[1].warnings).toContain("une seule photo");
    expect(r[1].confidence).toBeLessThanOrEqual(0.5);
  });

  it("suit l'IA quand elle dit « c'est peut-être le même que le 1 »", () => {
    const seule = (maybeSameAs: number | null) => reconcileSegments([seg([0, 1], 1, "veste", "Gris"), seg([2], 2, "gilet", "Beige", { maybeSameAs })], times);
    expect(seule(null)).toHaveLength(2);
    expect(seule(1)).toHaveLength(1);
  });

  it("l'étiquette photographiée en premier va au vêtement d'après", () => {
    const r = reconcileSegments([seg([0], 1, "vêtement", "Blanc", { vues: ["etiquette_marque"] }), seg([1, 2, 3], 2, "pull", "Bleu")], times);
    expect(rangees(r)).toEqual([[0, 1, 2, 3]]);
    expect(r[0].info.type).toBe("pull");
  });

  it("grande séance : reprend au dernier vêtement sans compter deux fois une photo", () => {
    // Le 1 revient en fin de lot : ses premières photos sont classées, les dernières seront relues.
    const lot = reunirMemesNumeros([seg([0, 1], 1, "jean", "Bleu"), seg([2, 3, 4], 2, "robe", "Rouge"), seg([5, 6], 1, "jean", "Bleu")]);
    expect(rangees(lot)).toEqual([[0, 1, 5, 6], [2, 3, 4]]);
    const next = nextChunkStart(0, 7, 20, lot);
    expect(next).toBe(5);
    expect(rangees(settledSegments(lot, next))).toEqual([[0, 1], [2, 3, 4]]);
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
