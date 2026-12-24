import { describe, expect, it } from "vitest";
import { serieDepassee } from "./draft-series";

describe("serieDepassee", () => {
  it("oublie une série terminée dont tous les articles sont déjà en vente", () => {
    expect(serieDepassee({ codes: ["A-0001", "A-0002"], index: 2 }, ["A-0006", "A-0008"])).toBe(true);
  });
  it("garde une série terminée tant qu'un de ses articles attend d'être publié", () => {
    expect(serieDepassee({ codes: ["A-0001", "A-0002"], index: 2 }, ["A-0002", "A-0006"])).toBe(false);
  });
  it("garde une série arrêtée s'il reste un article à passer", () => {
    expect(serieDepassee({ codes: ["A-0001", "A-0002"], index: 1 }, ["A-0002"])).toBe(false);
  });
  it("oublie une série arrêtée dont il ne reste rien à passer", () => {
    expect(serieDepassee({ codes: ["A-0001", "A-0002"], index: 1 }, ["A-0001"])).toBe(true);
  });
});
