import { describe, expect, it } from "vitest";
import { suggestPrefix } from "./prefix";

describe("suggestPrefix", () => {
  it("première lettre du prénom", () => expect(suggestPrefix("Maman", ["A"])).toBe("M"));
  it("accents enlevés", () => expect(suggestPrefix("Élodie", ["A"])).toBe("E"));
  it("lettre prise : la suivante du prénom", () => expect(suggestPrefix("Marc", ["A", "M"])).toBe("R"));
  it("rien dans le prénom : première libre", () => expect(suggestPrefix("123", ["A"])).toBe("B"));
});
