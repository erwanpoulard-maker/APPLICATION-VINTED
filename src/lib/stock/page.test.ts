import { describe, expect, it } from "vitest";
import { parseResults, readSnapshotPage, readSnapshotVariants, snapshotOf } from "./page";

const id = "3f1c2b8e-1d2a-4c55-9e0f-1a2b3c4d5e6f";
const read = { ok: true, removed: false, available: true, goodsId: "601099512345678", title: "Pull", priceCents: 849, variants: [{ specs: { Taille: "M" }, available: true, left: 3, priceCents: 849 }] };

describe("parseResults", () => {
  it("garde les relevés valables, ignore les autres", () => {
    const out = parseResults({
      results: [
        { id, at: 1_700_000_000_000, page: read },
        { id: "pas-un-uuid", at: 1, page: read },
        { id, at: 1_700_000_000_001, page: { ok: false, problem: "verification" } },
        { id, at: 1_700_000_000_002, page: { ok: false, problem: "nimporte" } },
        { id, at: 1_700_000_000_003, page: { ok: true } },
      ],
    });
    expect(out.map((r) => (r.page.ok ? "lu" : r.page.problem))).toEqual(["lu", "verification", "illisible"]);
  });
  it("une date dans le futur est ramenée à maintenant ; 60 relevés au plus", () => {
    const [r] = parseResults({ results: [{ id, at: Date.now() + 86_400_000, page: read }] });
    expect(r.at).toBeLessThanOrEqual(Date.now());
    expect(parseResults({ results: Array.from({ length: 80 }, () => ({ id, at: 1, page: read })) })).toHaveLength(60);
    expect(parseResults(null)).toEqual([]);
    expect(parseResults({ results: "x" })).toEqual([]);
  });
  it("nombres et textes bornés", () => {
    const [r] = parseResults({ results: [{ id, at: 1, page: { ...read, variants: [{ specs: { Taille: "M" }, available: true, left: -4, priceCents: 1.5 }] } }] });
    expect(r.page.ok && r.page.variants[0]).toEqual({ specs: { Taille: "M" }, available: true, left: null, priceCents: null });
  });
});

describe("snapshot", () => {
  it("relu pour recalculer l'état", () => {
    const snap = JSON.parse(JSON.stringify(snapshotOf(read as never, 1_700_000_000_000)));
    expect(readSnapshotVariants(snap)).toEqual(read.variants);
    expect(readSnapshotPage(snap)).toMatchObject({ ok: true, available: true, removed: false, variants: read.variants });
    expect(readSnapshotPage(null)).toBeNull();
    expect(readSnapshotVariants({})).toEqual([]);
  });
});
