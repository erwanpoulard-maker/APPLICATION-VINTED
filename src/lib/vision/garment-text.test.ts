import { describe, expect, it } from "vitest";
import { garmentTitle, guessCategoryKey } from "./garment-text";

describe("textes tirés de la reconnaissance", () => {
  it("compose un titre court", () => {
    expect(
      garmentTitle({ type: "t-shirt", audience: null, color: "Vert", brand: "Bisbee", size: "M", material: null, distinctive: null, defects: [] }),
    ).toBe("T-shirt Bisbee vert");
  });

  it("devine la catégorie", () => {
    expect(guessCategoryKey("maillot de bain une pièce")).toBe("maillot");
    expect(guessCategoryKey("short de bain")).toBe("maillot");
    expect(guessCategoryKey("sweat à capuche")).toBe("haut");
    expect(guessCategoryKey("jean slim")).toBe("pantalon");
    expect(guessCategoryKey("veste en jean")).toBe("veste");
    expect(guessCategoryKey("baskets")).toBe("chaussures");
    expect(guessCategoryKey("objet inconnu")).toBeNull();
  });
});
