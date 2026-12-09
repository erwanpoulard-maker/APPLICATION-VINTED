import { describe, expect, it } from "vitest";
import { dueBucket } from "./reminders";

describe("dueBucket", () => {
  const now = Date.parse("2026-12-09T20:00:00Z"); // 21 h à Paris
  it("classe selon le jour à Paris", () => {
    expect(dueBucket("2026-12-08T22:59:00Z", now)).toBe("en_retard"); // 8 déc. 23 h 59 à Paris
    expect(dueBucket("2026-12-08T23:00:00Z", now)).toBe("aujourdhui"); // 9 déc. 0 h à Paris
    expect(dueBucket("2026-12-09T22:59:00Z", now)).toBe("aujourdhui");
    expect(dueBucket("2026-12-09T23:00:00Z", now)).toBe("a_venir");
  });
});
