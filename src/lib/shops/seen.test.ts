import { describe, expect, it } from "vitest";
import { planSeenAccounts } from "./seen";

const b1 = { id: "1", name: "Boutique 1", vintedMemberId: "100" };
const b1free = { ...b1, vintedMemberId: null };

describe("planSeenAccounts", () => {
  it("compte déjà relié : rien à faire", () => {
    expect(planSeenAccounts([{ memberId: "100", login: "moi" }], [b1])).toEqual({ known: ["100"], create: [], ask: null, free: [] });
  });
  it("nouveau compte, toutes les boutiques reliées : création automatique", () => {
    const r = planSeenAccounts([{ memberId: "200", login: "autre" }], [b1]);
    expect(r.create.map((a) => a.memberId)).toEqual(["200"]);
    expect(r.ask).toBeNull();
  });
  it("une boutique attend son compte : on demande, le plus récent d'abord", () => {
    const r = planSeenAccounts(
      [
        { memberId: "200", login: "a", at: 1 },
        { memberId: "300", login: "b", at: 2 },
      ],
      [b1free],
    );
    expect(r.create).toEqual([]);
    expect(r.ask?.memberId).toBe("300");
    expect(r.free.map((s) => s.id)).toEqual(["1"]);
  });
});
