import { describe, expect, it } from "vitest";
import { direJour, jourDe, minuitA, parJour } from "./jours";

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
});
