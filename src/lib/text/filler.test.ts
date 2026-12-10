import { describe, expect, it } from "vitest";
import { stripFiller } from "./filler";

describe("stripFiller", () => {
  it("retire les formules qui vendent au lieu de décrire", () => {
    expect(stripFiller("Pull coloré à motif losange, léger et facile à porter au quotidien.")).toBe("Pull coloré à motif losange, léger.");
    expect(stripFiller("Joli pull col zippé, confortable et facile à porter au quotidien.")).toBe("Joli pull col zippé.");
    expect(stripFiller("Jean coupe droite, idéal pour un look décontracté.")).toBe("Jean coupe droite.");
    expect(stripFiller("Chemise en lin. Parfaite pour l'été.")).toBe("Chemise en lin.");
  });
  it("garde une description factuelle intacte", () => {
    expect(stripFiller("Jean coupe droite, délavage clair, cinq poches.")).toBe("Jean coupe droite, délavage clair, cinq poches.");
    expect(stripFiller("Sweat à capuche gris et noir, logo brodé.")).toBe("Sweat à capuche gris et noir, logo brodé.");
  });
  it("renvoie null quand il ne reste rien", () => {
    expect(stripFiller("Facile à porter au quotidien.")).toBeNull();
    expect(stripFiller(null)).toBeNull();
  });
});
