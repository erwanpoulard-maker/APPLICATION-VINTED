import { describe, expect, it } from "vitest";
import { describeGarment, lookalikes, mergeInto, moveMany, newGroupFrom, parseGroupNumber, trashMany, mergeWithPrevious, movePhoto, numeroter, restorePhoto, setMain, shiftPhoto, splitAt, trashPhoto, type GroupingState } from "./group-edit";

const state = (): GroupingState => ({
  groups: [
    { key: "a", photoIds: ["1", "2", "3"], confidence: 0.4, source: "date", notes: ["x"] },
    { key: "b", photoIds: ["4", "5"], confidence: 0.9, source: "vision", notes: [] },
  ],
  trash: [],
});
const ids = (s: GroupingState) => s.groups.map((g) => g.photoIds);

describe("corrections des groupes", () => {
  it("déplace une photo vers le groupe suivant, en première position", () => {
    const s = shiftPhoto(state(), "3", 1);
    expect(ids(s)).toEqual([["1", "2"], ["3", "4", "5"]]);
    expect(s.groups.every((g) => g.confidence === 1)).toBe(true);
  });

  it("supprime un groupe devenu vide", () => {
    let s = movePhoto(state(), "4", "a");
    s = movePhoto(s, "5", "a");
    expect(ids(s)).toEqual([["1", "2", "3", "4", "5"]]);
  });

  it("sépare un groupe en deux vêtements", () => {
    const s = splitAt(state(), "2");
    expect(ids(s)).toEqual([["1"], ["2", "3"], ["4", "5"]]);
  });

  it("fusionne deux groupes", () => {
    expect(ids(mergeWithPrevious(state(), "b"))).toEqual([["1", "2", "3", "4", "5"]]);
  });

  it("garde le numéro tapé quand on sépare ou qu'on réunit", () => {
    const s = numeroter(state(), "a", "1.1");
    expect(s.groups.map((g) => g.numero)).toEqual(["1.1", undefined]);
    expect(splitAt(s, "2").groups.map((g) => g.numero)).toEqual(["1.1", undefined, undefined]);
    expect(mergeWithPrevious(s, "b").groups[0].numero).toBe("1.1");
    expect(mergeInto(numeroter(state(), "b", "1.2"), "b", "a").groups[0].numero).toBe("1.2");
    expect(numeroter(s, "a", null).groups[0].numero).toBeNull();
  });

  it("met à la corbeille puis restaure au bon endroit", () => {
    let s = trashPhoto(state(), "4");
    expect(s.trash).toEqual(["4"]);
    expect(ids(s)).toEqual([["1", "2", "3"], ["5"]]);
    s = restorePhoto(s, "4", ["1", "2", "3", "4", "5"]);
    expect(s.trash).toEqual([]);
    expect(ids(s)).toEqual([["1", "2", "3", "4"], ["5"]]);
  });

  it("choisit la photo principale", () => {
    expect(ids(setMain(state(), "3"))[0]).toEqual(["3", "1", "2"]);
  });

  it("résume un vêtement reconnu", () => {
    expect(
      describeGarment({ type: "t-shirt", audience: "homme", color: "vert", brand: "Bisbee", size: "M", material: null, distinctive: null, defects: [] }),
    ).toBe("T-shirt vert · Bisbee · taille M");
  });
});

describe("vêtements photographiés dans le désordre", () => {
  const info = (type: string, color: string, brand: string | null = null, size: string | null = null) => ({
    type, color, brand, size, audience: null, material: null, distinctive: null, defects: [],
  });
  const g = (key: string, i?: ReturnType<typeof info>) => ({ key, photoIds: [`${key}1`, `${key}2`], confidence: 0.9, source: "vision" as const, info: i, notes: [] });

  it("repère un groupe éloigné qui ressemble (même type, même couleur)", () => {
    const groups = [g("a", info("jean", "bleu brut", "Levi's")), g("b", info("pull", "gris")), g("c", info("Jean", "bleu", "levi's"))];
    expect(lookalikes(groups).get("c")).toBe("a");
    expect(lookalikes(groups).has("b")).toBe(false);
  });

  it("ne propose rien si la marque ou la taille diffèrent", () => {
    expect(lookalikes([g("a", info("jean", "bleu", "Levi's")), g("b", info("pull", "gris")), g("c", info("jean", "bleu", "Lee"))]).size).toBe(0);
    expect(lookalikes([g("a", info("jean", "bleu", null, "W32")), g("b"), g("c", info("jean", "bleu", null, "W34"))]).size).toBe(0);
  });

  it("fusionne deux groupes non voisins", () => {
    const state: GroupingState = { groups: [g("a"), g("b"), g("c")], trash: [] };
    const next = mergeInto(state, "c", "a");
    expect(next.groups.map((x) => x.key)).toEqual(["a", "b"]);
    expect(next.groups[0].photoIds).toEqual(["a1", "a2", "c1", "c2"]);
  });
});

describe("plusieurs photos à la fois", () => {
  const g = (key: string, ids: string[]) => ({ key, photoIds: ids, confidence: 0.9, source: "vision" as const, notes: [] });
  const state: GroupingState = { groups: [g("a", ["1", "2", "3"]), g("b", ["4", "5"]), g("c", ["6"])], trash: [] };

  it("déplace une sélection vers un vêtement", () => {
    const next = moveMany(state, ["2", "6"], "b");
    expect(next.groups.map((x) => x.photoIds)).toEqual([["1", "3"], ["4", "5", "2", "6"]]);
  });

  it("met une sélection à la corbeille", () => {
    const next = trashMany(state, ["1", "4"]);
    expect(next.trash).toEqual(["1", "4"]);
    expect(next.groups[0].photoIds).toEqual(["2", "3"]);
  });

  it("fait un nouveau vêtement juste après celui d'origine", () => {
    const next = newGroupFrom(state, ["2", "3"]);
    expect(next.groups.map((x) => x.photoIds)).toEqual([["1"], ["2", "3"], ["4", "5"], ["6"]]);
  });

  it("comprend « vêtement 11 »", () => {
    expect(parseGroupNumber("vêtement 11", 12)).toBe(10);
    expect(parseGroupNumber("3", 2)).toBeNull();
    expect(parseGroupNumber("abc", 5)).toBeNull();
  });
});
