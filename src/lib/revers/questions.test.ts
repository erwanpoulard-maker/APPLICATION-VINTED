import { describe, expect, it } from "vitest";
import type { Piece } from "./piece";
import { aRepondre, prixHabituel, questionsDe, resteAilleurs, taillesProposees } from "./questions";

const piece = (p: Partial<Piece>): Piece => ({ id: Math.random().toString(), etape: "pret", manque: [], prix: null, categorieKey: "f.vet.jeans.jeans_droits", ...p }) as Piece;

describe("questions de « Finir »", () => {
  it("ne demande que ce qui manque, et le numéro en dernier s'il n'est pas encore écrit", () => {
    expect(questionsDe({ manque: ["prix", "taille"], numero: null })).toEqual(["taille", "prix", "numero"]);
    expect(aRepondre(["prix", "état", "titre", "taille"])).toEqual(["taille", "etat", "prix"]);
    expect(questionsDe({ manque: ["prix"], numero: "1.4" })).toEqual(["prix"]);
    expect(questionsDe({ manque: [], numero: "1.4" })).toEqual([]);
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
});
