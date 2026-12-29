import { describe, expect, it } from "vitest";
import { direDepuis, direJour, jourDe, minuitA, moisVoisin, parJour, ranger } from "./jours";

describe("jours d'ajout", () => {
  it("compte les jours à l'heure de Paris", () => {
    expect(jourDe("2026-12-27T23:30:00Z")).toBe("2026-12-28");
    expect(jourDe("2026-07-14T21:59:00Z")).toBe("2026-07-14");
  });

  it("trouve minuit à Paris, l'été comme l'hiver", () => {
    expect(minuitA("2026-12-28")).toBe("2026-12-27T23:00:00.000Z");
    expect(minuitA("2026-07-14")).toBe("2026-07-13T22:00:00.000Z");
    // Les deux jours où l'heure change.
    expect(minuitA("2026-03-29")).toBe("2026-03-28T23:00:00.000Z");
    expect(minuitA("2026-10-25")).toBe("2026-10-24T22:00:00.000Z");
  });

  it("parle comme on parle", () => {
    expect(direJour("2026-12-28", "2026-12-28")).toBe("Aujourd’hui");
    expect(direJour("2026-12-27", "2026-12-28")).toBe("Hier");
    expect(direJour("2026-12-26", "2026-12-28")).toBe("Samedi 26 décembre");
    expect(direJour("2026-12-31", "2027-01-01")).toBe("Hier");
    expect(direJour("2026-12-24", "2027-01-01")).toBe("Jeudi 24 décembre 2026");
  });

  it("met la dernière séance en premier, dans l'ordre des photos", () => {
    const p = (jour: string, n: number) => ({ jour, n });
    expect(parJour([p("2026-12-24", 3), p("2026-12-28", 9), p("2026-12-28", 8), p("2026-12-24", 1)])).toEqual([
      { jour: "2026-12-28", pieces: [p("2026-12-28", 8), p("2026-12-28", 9)] },
      { jour: "2026-12-24", pieces: [p("2026-12-24", 1), p("2026-12-24", 3)] },
    ]);
  });

  it("dit depuis quand une annonce est en ligne", () => {
    expect(direDepuis("2026-12-28", "2026-12-28")).toBe("aujourd’hui");
    expect(direDepuis("2026-12-27", "2026-12-28")).toBe("hier");
    expect(direDepuis("2026-12-12", "2026-12-28")).toBe("il y a 16 jours");
  });

  it("passe d'un mois à l'autre, d'une année à l'autre", () => {
    expect(moisVoisin("2026-12", 1)).toBe("2027-01");
    expect(moisVoisin("2027-01", -1)).toBe("2026-12");
    expect(moisVoisin("2026-06", -1)).toBe("2026-05");
  });

  it("range par numéro comme on compte, les articles sans numéro à la fin", () => {
    const p = (n: number, numero: string | null) => ({ jour: "2026-12-28", n, numero });
    const lus = (tri: "jour" | "numero") => ranger([p(3, "A10"), p(4, null), p(2, "A9"), p(5, null), p(1, "1.2")], tri).flatMap((g) => g.pieces.map((x) => x.numero ?? x.n));
    expect(lus("numero")).toEqual(["1.2", "A9", "A10", 5, 4]);
    expect(lus("jour")).toEqual(["1.2", "A9", "A10", 4, 5]);
  });
});
