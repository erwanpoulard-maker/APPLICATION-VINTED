import { describe, expect, it } from "vitest";
import { findSimilar, similarMessage, type SimilarCandidate } from "./similar";
import { missingForPublish, normalizePublishSettings, planPublishing } from "./publish-plan";
import { lifecycleProposal, parseLifecycleRules, DEFAULT_LIFECYCLE } from "./lifecycle";
import { pickListingTemplate } from "./listing-templates";

const base = (o: Partial<SimilarCandidate>): SimilarCandidate => ({
  id: o.code ?? "x", code: "A-0000", title: null, categoryKey: null, size: null, brand: null, color: null, priceCents: 2000, online: true, ...o,
});

describe("articles similaires", () => {
  const target = base({ id: "t", code: "A-0001", title: "Jean Levi's 501", categoryKey: "h.vet.jeans.jeans_coupe_droite", size: "W32 - 42FR", brand: "Levi's", color: "Bleu" });
  it("propose la taille au-dessus et écarte les autres rayons et catégories", () => {
    const r = findSimilar(target, [
      base({ id: "a", code: "A-0002", categoryKey: "h.vet.jeans.jeans_coupe_droite", size: "W33 - 42FR", brand: "Levi's" }),
      base({ id: "b", code: "A-0003", categoryKey: "f.vet.jeans", size: "W32 - 42FR", brand: "Levi's" }),
      base({ id: "c", code: "A-0004", categoryKey: "h.vet.sweats.sweats", size: "M", brand: "Levi's" }),
      base({ id: "d", code: "A-0005", categoryKey: "h.vet.jeans.jeans_slim", size: "W32 - 42FR", color: "Bleu" }),
    ]);
    expect(r.map((x) => x.id)).toEqual(["a", "d"]);
    expect(r[0].sizeRelation).toBe("plus_grand");
    expect(r[0].reasons).toContain("taille au-dessus");
  });
  it("le message ne cite que les articles en ligne", () => {
    const r = findSimilar(target, [
      base({ id: "a", code: "A-0002", title: "Jean Levi's 501 W33", categoryKey: "h.vet.jeans.jeans_coupe_droite", size: "W33 - 42FR", brand: "Levi's", priceCents: 2500 }),
      base({ id: "e", code: "A-0006", categoryKey: "h.vet.jeans.jeans_coupe_droite", size: "W32 - 42FR", online: false }),
    ]);
    expect(r).toHaveLength(2);
    const msg = similarMessage(r)!;
    expect(msg).toContain("Jean Levi's 501 W33");
    expect(msg).toContain("25 €");
    expect(msg).not.toContain("A-0006");
    expect(similarMessage(r.filter((x) => !x.online))).toBeNull();
  });
});

describe("planning de publication", () => {
  // Jeudi 10 décembre 2026, 10 h à Paris.
  const now = Date.parse("2026-12-10T09:00:00Z");
  it("remplit aujourd'hui moins ce qui est déjà publié, puis les jours suivants", () => {
    const { days, later } = planPublishing([1, 2, 3, 4, 5, 6, 7, 8], { perDay: 3, time: "17:00", days: [1, 2, 3, 4, 5, 6, 0] }, { nowMs: now, publishedToday: 1, horizon: 3 });
    expect(days.map((d) => [d.date, d.items])).toEqual([["2026-12-10", [1, 2]], ["2026-12-11", [3, 4, 5]], ["2026-12-12", [6, 7, 8]]]);
    expect(days[0].isToday).toBe(true);
    expect(later).toEqual([]);
  });
  it("saute les jours sans publication", () => {
    const { days, later } = planPublishing([1, 2, 3], { perDay: 1, time: "17:00", days: [0] }, { nowMs: now, publishedToday: 0, horizon: 2 });
    expect(days.map((d) => d.date)).toEqual(["2026-12-13", "2026-12-20"]);
    expect(later).toEqual([3]);
  });
  it("réglages illisibles → valeurs par défaut", () => {
    expect(normalizePublishSettings({ publish_per_day: 0, publish_time: "25h", publish_days: [] })).toEqual({ perDay: 5, time: "17:00", days: [1, 2, 3, 4, 5, 6, 0] });
  });
  it("liste ce qui manque", () => {
    expect(missingForPublish({ title: " ", priceCents: null, photoCount: 0, categoryKey: "h.vet.jeans.jeans_slim" })).toEqual(["titre", "prix", "photos"]);
  });
});

describe("cycle de vie", () => {
  const listedAt = "2026-12-01T10:00:00Z";
  const at = (day: number) => Date.parse(listedAt) + day * 86_400_000 + 3600_000;
  const empty = { closed: new Set<number>(), snoozed: new Map<number, number>() };
  it("rien avant J+7, puis une baisse arrondie à l'euro", () => {
    expect(lifecycleProposal({ listedAt, nowMs: at(6), rules: DEFAULT_LIFECYCLE, state: empty, priceCents: 2500, floorCents: null })).toBeNull();
    const p = lifecycleProposal({ listedAt, nowMs: at(7), rules: DEFAULT_LIFECYCLE, state: empty, priceCents: 2500, floorCents: null })!;
    expect(p.rule.day).toBe(7);
    expect(p.suggestedCents).toBe(2200);
  });
  it("ne descend jamais sous le plancher", () => {
    const p = lifecycleProposal({ listedAt, nowMs: at(8), rules: DEFAULT_LIFECYCLE, state: empty, priceCents: 2000, floorCents: 1950 })!;
    expect(p.suggestedCents).toBeNull();
    expect(p.atFloor).toBe(true);
    const q = lifecycleProposal({ listedAt, nowMs: at(8), rules: DEFAULT_LIFECYCLE, state: empty, priceCents: 2500, floorCents: 2350 })!;
    expect(q.suggestedCents).toBe(2400);
  });
  it("seule l'étape échue la plus récente compte ; faite ou reportée, elle disparaît", () => {
    expect(lifecycleProposal({ listedAt, nowMs: at(15), rules: DEFAULT_LIFECYCLE, state: empty, priceCents: 2500, floorCents: null })!.rule.action).toBe("republier");
    expect(lifecycleProposal({ listedAt, nowMs: at(15), rules: DEFAULT_LIFECYCLE, state: { closed: new Set([14]), snoozed: new Map() }, priceCents: 2500, floorCents: null })).toBeNull();
    const snoozed = { closed: new Set<number>(), snoozed: new Map([[14, at(17)]]) };
    expect(lifecycleProposal({ listedAt, nowMs: at(16), rules: DEFAULT_LIFECYCLE, state: snoozed, priceCents: 2500, floorCents: null })).toBeNull();
    expect(lifecycleProposal({ listedAt, nowMs: at(18), rules: DEFAULT_LIFECYCLE, state: snoozed, priceCents: 2500, floorCents: null })).not.toBeNull();
  });
  it("règles illisibles écartées", () => {
    expect(parseLifecycleRules([{ day: 10, action: "baisse", percent: 80 }, { day: 3, action: "republier" }, { day: "x" }])).toEqual([{ day: 3, action: "republier" }]);
    expect(parseLifecycleRules(null)).toBe(DEFAULT_LIFECYCLE);
  });
});

describe("modèles d'annonce", () => {
  const t = (id: string, category_key: string | null) => ({ id, name: id, category_key, title_template: "", description_template: "" });
  const list = [t("jeans", "h.vet.jeans"), t("slim", "h.vet.jeans.jeans_slim"), t("libre", null)];
  it("prend le choix de la fiche, sinon la catégorie la plus précise", () => {
    expect(pickListingTemplate(list, { templateId: "libre", categoryKey: "h.vet.jeans.jeans_slim" })?.id).toBe("libre");
    expect(pickListingTemplate(list, { categoryKey: "h.vet.jeans.jeans_slim" })?.id).toBe("slim");
    expect(pickListingTemplate(list, { categoryKey: "h.vet.jeans.jeans_skinny" })?.id).toBe("jeans");
    expect(pickListingTemplate(list, { categoryKey: "h.vet.sweats" })).toBeNull();
  });
});
