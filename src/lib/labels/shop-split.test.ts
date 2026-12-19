import { describe, expect, it } from "vitest";
import { splitLabelsByShop } from "./shop-split";

const shops = [
  { id: "a", name: "Erwan", vintedMemberId: "1", active: true },
  { id: "m", name: "Boutique 2", vintedMemberId: "2", active: false },
  { id: "f", name: "Frère", vintedMemberId: null, active: false },
];

describe("splitLabelsByShop", () => {
  it("une seule boutique : tout est pour elle", () => {
    expect(splitLabelsByShop([{ vintedMemberId: "9" }], [shops[0]]).here).toHaveLength(1);
  });
  it("le bordereau du compte de Boutique 2 attend Boutique 2", () => {
    const r = splitLabelsByShop([{ vintedMemberId: "2" }, { vintedMemberId: "1" }, { vintedMemberId: "" }], shops);
    expect(r.here).toEqual([{ vintedMemberId: "1" }, { vintedMemberId: "" }]);
    expect(r.elsewhere).toEqual({ "Boutique 2": 1 });
  });
});
