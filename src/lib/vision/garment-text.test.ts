import { describe, expect, it } from "vitest";
import { garmentTitle } from "./garment-text";

describe("textes tirés de la reconnaissance", () => {
  it("compose un titre court", () => {
    expect(
      garmentTitle({ type: "t-shirt", audience: null, color: "Vert", brand: "Bisbee", size: "M", material: null, distinctive: null, defects: [] }),
    ).toBe("T-shirt Bisbee vert");
  });
});
