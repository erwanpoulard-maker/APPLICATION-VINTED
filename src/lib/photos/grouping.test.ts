import { describe, expect, it } from "vitest";
import { CONFIDENCE_REVIEW_THRESHOLD, formatGap, proposeGroups, type DatedPhoto } from "./grouping";

/** Construit une séance à partir d'écarts en secondes. */
function session(gaps: number[], start = "2026-12-09T07:18:49Z"): DatedPhoto[] {
  let t = Date.parse(start);
  const photos: DatedPhoto[] = [{ id: "p1", takenAt: new Date(t).toISOString(), dateStatus: "ok" }];
  gaps.forEach((g, i) => {
    t += g * 1000;
    photos.push({ id: `p${i + 2}`, takenAt: new Date(t).toISOString(), dateStatus: "ok" });
  });
  return photos;
}

describe("proposeGroups", () => {
  // Cas mesuré sur les vraies photos : 30 s dans un même article, 38 s entre deux articles.
  const tricky = session([
    5, 30, 8, // article 1 : 4 photos, dont une pause de 30 s
    38, // changement d'article
    6, 12, 9, // article 2 : 4 photos
    95, // changement d'article
    7, 11, // article 3 : 3 photos
  ]);

  it("avec le nombre d'articles saisis, coupe aux N−1 plus grands écarts", () => {
    const r = proposeGroups(tricky, { expectedGroups: 3 });
    expect(r.mode).toBe("nombre_articles");
    expect(r.groups.map((g) => g.photoIds.length)).toEqual([4, 4, 3]);
    expect(r.groups[0].photoIds).toEqual(["p1", "p2", "p3", "p4"]);
  });

  it("un seuil fixe de 45 s fusionnerait les deux premiers articles", () => {
    const r = proposeGroups(tricky, { gapSeconds: 45 });
    expect(r.groups.map((g) => g.photoIds.length)).toEqual([8, 3]);
  });

  it("signale les coupures peu nettes avec une confiance basse", () => {
    const r = proposeGroups(tricky, { expectedGroups: 3 });
    const [g1, g2, g3] = r.groups;
    // 38 s de coupure contre 30 s de pause interne : à vérifier.
    expect(g1.confidence).toBeLessThan(CONFIDENCE_REVIEW_THRESHOLD);
    expect(g1.reasons.some((x) => x.kind === "coupure_faible")).toBe(true);
    // Article 3 : 95 s de coupure contre 11 s d'écart interne : sûr.
    expect(g3.confidence).toBeGreaterThanOrEqual(0.9);
    expect(g2.gapBefore).toBe(38);
    expect(g2.gapAfter).toBe(95);
  });

  it("met de côté les photos sans date, sans les classer", () => {
    const photos = [...session([5, 60, 5]), { id: "capture", takenAt: null, dateStatus: "absente" as const }];
    const r = proposeGroups(photos, { expectedGroups: 2 });
    expect(r.undated).toEqual(["capture"]);
    expect(r.groups.flatMap((g) => g.photoIds)).not.toContain("capture");
  });

  it("trie par date de prise de vue, pas par ordre d'arrivée", () => {
    const photos: DatedPhoto[] = [
      { id: "b", takenAt: "2026-12-09T07:19:20Z" },
      { id: "a", takenAt: "2026-12-09T07:19:00Z" },
    ];
    expect(proposeGroups(photos).groups[0].photoIds).toEqual(["a", "b"]);
  });

  it("ne crée pas plus de groupes qu'il n'y a de photos", () => {
    const r = proposeGroups(session([10, 10]), { expectedGroups: 10 });
    expect(r.groups).toHaveLength(3);
    expect(r.groups.every((g) => g.reasons.some((x) => x.kind === "photo_seule"))).toBe(true);
    expect(r.groups.every((g) => g.confidence < CONFIDENCE_REVIEW_THRESHOLD)).toBe(true);
  });

  it("gère une séance vide", () => {
    expect(proposeGroups([], { expectedGroups: 3 }).groups).toEqual([]);
  });
});

describe("formatGap", () => {
  it("affiche les écarts lisiblement", () => {
    expect(formatGap(38)).toBe("38 s");
    expect(formatGap(355)).toBe("5 min 55 s");
    expect(formatGap(120)).toBe("2 min");
  });
});
