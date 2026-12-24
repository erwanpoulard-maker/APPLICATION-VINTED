import { describe, expect, it } from "vitest";
import type { Piece } from "./piece";
import { murDeBacs, prixHabituel, questionsDe, resteAilleurs, taillesProposees } from "./questions";

const piece = (p: Partial<Piece>): Piece => ({ id: Math.random().toString(), etape: "pret", manque: [], bac: null, prix: null, categorieKey: "f.vet.jeans.jeans_droits", ...p }) as Piece;

describe("questions de « Finir »", () => {
  it("demande ce qui manque, et le bac en dernier", () => {
    expect(questionsDe({ manque: ["prix", "état", "taille"], bac: null })).toEqual(["taille", "etat", "prix", "bac"]);
    expect(questionsDe({ manque: ["prix"], bac: "A3" })).toEqual(["prix"]);
    expect(resteAilleurs({ manque: ["titre", "prix", "photos à compléter"] })).toEqual(["titre", "photos à compléter"]);
  });
  it("propose des tailles de jean courantes", () => {
    const t = taillesProposees("f.vet.jeans.jeans_droits");
    expect(t.length).toBeGreaterThan(5);
    expect(t.length).toBeLessThanOrEqual(20);
  });
  it("compare aux articles de la même famille", () => {
    const p = piece({});
    expect(prixHabituel(p, [p, piece({ prix: 1600 }), piece({ prix: 1900 }), piece({ prix: 9900, categorieKey: "h.vet.manteaux.x" })])).toEqual({ cents: 1800, nombre: 2 });
    expect(prixHabituel(p, [p])).toBeNull();
  });
  it("trouve le premier bac libre", () => {
    const m = murDeBacs([piece({ bac: "A1" }), piece({ bac: "Bac A2" }), piece({ bac: "a4" }), piece({ bac: "A3", etape: "vendu" })]);
    expect(m.libre).toBe("A3");
    expect(m.cases[0].nom).toBe("A1");
    expect(m.cases[1].occupants).toHaveLength(1);
    expect(murDeBacs([]).libre).toBe("A1");
    expect(murDeBacs([piece({ bac: "Étagère du haut" })])).toMatchObject({ cases: [], libre: null, autres: ["Étagère du haut"] });
  });
  it("décale le mur quand les premiers bacs sont pleins", () => {
    const m = murDeBacs(Array.from({ length: 40 }, (_, i) => piece({ bac: `B${i + 1}` })));
    expect(m.libre).toBe("B41");
    expect(m.cases.map((c) => c.nom)).toContain("B41");
  });
});
