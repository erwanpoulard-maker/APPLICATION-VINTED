import { describe, expect, it } from "vitest";
import { joursRestants, lireCode } from "./essai";
import { navFor, sectionTabs } from "@/components/layout/nav-items";

describe("essai et remise", () => {
  it("compte les jours entamés, jamais en négatif", () => {
    const now = Date.parse("2026-12-24T12:00:00Z");
    expect(joursRestants("2026-12-25T13:00:00Z", now)).toBe(2);
    expect(joursRestants("2026-12-24T13:00:00Z", now)).toBe(1);
    expect(joursRestants("2026-12-20T13:00:00Z", now)).toBe(0);
  });
  it("lit un code seul ou un lien entier", () => {
    expect(lireCode(" 0123456789AB ")).toBe("0123456789ab");
    expect(lireCode("https://exemple.fr/inscription?remise=0123456789ab&x=1")).toBe("0123456789ab");
    expect(lireCode("bonjour")).toBeNull();
  });
});

describe("menu selon le compte", () => {
  it("cache les outils internes aux autres comptes", () => {
    const adresses = navFor(false).flatMap((n) => n.pages.map((p) => p.href as string));
    for (const p of ["/recherche", "/recherche/stock", "/argent", "/recettes", "/conseils", "/articles/mannequin"]) expect(adresses).not.toContain(p);
    for (const p of ["/importer", "/articles", "/publication", "/reglages"]) expect(adresses).toContain(p);
    expect(navFor(true).flatMap((n) => n.pages.map((p) => p.href as string))).toContain("/recherche");
  });
  it("retire aussi les onglets internes", () => {
    expect(sectionTabs("/articles", false)?.pages.some((p) => p.href === "/articles/mannequin")).toBe(false);
    expect(sectionTabs("/articles", true)?.pages.some((p) => p.href === "/articles/mannequin")).toBe(true);
  });
});
