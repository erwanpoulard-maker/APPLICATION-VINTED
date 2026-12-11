import { describe, expect, it } from "vitest";
import { whenFr } from "./when";

describe("whenFr", () => {
  const now = new Date("2026-12-11T15:00:00Z");
  it("dit aujourd’hui, hier ou la date", () => {
    expect(whenFr(new Date("2026-12-11T11:58:11Z"), now)).toBe("aujourd’hui à 12 h 58");
    expect(whenFr(new Date("2026-12-10T22:05:00Z"), now)).toBe("hier à 23 h 05");
    expect(whenFr(new Date("2026-12-09T07:30:00Z"), now)).toBe("le 9 décembre à 8 h 30");
    expect(whenFr(new Date("2025-03-02T07:30:00Z"), now)).toBe("le 2 mars 2025 à 8 h 30");
  });
});
