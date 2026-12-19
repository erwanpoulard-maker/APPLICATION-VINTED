import { describe, expect, it } from "vitest";
import { nextShopName, suggestPrefix } from "./prefix";

describe("suggestPrefix", () => {
  it("sans nom : première lettre libre", () => expect(suggestPrefix("", ["A"])).toBe("B"));
  it("saute les lettres prises", () => expect(suggestPrefix("", ["A", "B", "c"])).toBe("D"));
  it("avec un nom : ses lettres d'abord", () => expect(suggestPrefix("Marc", ["A", "M"])).toBe("R"));
});

describe("nextShopName", () => {
  it("après Boutique 1", () => expect(nextShopName(["Boutique 1"])).toBe("Boutique 2"));
  it("premier numéro libre", () => expect(nextShopName(["Boutique 1", "boutique 3"])).toBe("Boutique 2"));
  it("ancien nom gardé", () => expect(nextShopName(["Mon atelier"])).toBe("Boutique 1"));
});
