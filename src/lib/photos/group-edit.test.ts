import { describe, expect, it } from "vitest";
import { describeGarment, mergeWithPrevious, movePhoto, restorePhoto, setMain, shiftPhoto, splitAt, trashPhoto, type GroupingState } from "./group-edit";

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
