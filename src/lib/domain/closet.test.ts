import { describe, expect, it } from "vitest";
import { cleanCloset, closetShop, matchCloset, vintedIdOf, type ClosetItem, type ClosetTarget } from "./closet";

const now = Date.parse("2026-12-24T12:00:00Z");
const seen = (id: string, title: string, label = ""): ClosetItem => ({ id, title, views: 10, favorites: 1, label, at: now });
const item = (id: string, title: string | null, vintedId: string | null = null, onSale = true): ClosetTarget => ({ id, title, onSale, vintedId });
const pairs = (items: ClosetTarget[], closet: ClosetItem[]) => matchCloset(items, closet).map((m) => `${m.item.id}=${m.seen.id}`).sort();

describe("matchCloset", () => {
  it("reconnaît le titre même si Vinted porte la taille en plus", () => {
    const items = [item("a", "Pull col V Tommy Hilfiger crème à clous dorés"), item("b", "maillot de bain de la marque charlotte"), item("c", "t-shirt BZB bleu claire")];
    const closet = [seen("1", "Pull col V Tommy Hilfiger crème à clous dorés - Taille L"), seen("2", "Maillot de bain de la marque charlotte - Taille 42/44"), seen("3", "T-shirt BZB bleu claire - Taille XS"), seen("4", "Pantalon")];
    expect(pairs(items, closet)).toEqual(["a=1", "b=2", "c=3"]);
  });
  it("préfère le numéro Vinted au titre", () => {
    expect(pairs([item("a", "Un tout autre titre", "7"), item("b", "Jean Levi's 511 slim")], [seen("7", "Jean Levi's 511 slim")])).toEqual(["a=7"]);
  });
  it("ne devine pas entre deux articles de même titre", () => {
    expect(pairs([item("a", "Jean Levi's 511 slim"), item("b", "Jean Levi's 511 slim")], [seen("1", "Jean Levi's 511 slim")])).toEqual([]);
  });
  it("départage deux articles jumeaux quand l'un est déjà relié", () => {
    expect(pairs([item("a", "Jean Levi's 511 slim", "1"), item("b", "Jean Levi's 511 slim")], [seen("1", "Jean Levi's 511 slim"), seen("2", "Jean Levi's 511 slim")])).toEqual(["a=1", "b=2"]);
  });
  it("ne devine pas entre deux annonces pour un article, sauf titre identique", () => {
    const a = [item("a", "Pull Tommy Hilfiger marine")];
    expect(pairs(a, [seen("1", "Pull Tommy Hilfiger marine - Taille L"), seen("2", "Pull Tommy Hilfiger marine - Taille M")])).toEqual([]);
    expect(pairs(a, [seen("1", "Pull Tommy Hilfiger marine"), seen("2", "Pull Tommy Hilfiger marine - Taille M")])).toEqual(["a=1"]);
  });
  it("ignore les annonces vendues, les brouillons et les titres trop courts", () => {
    expect(pairs([item("a", "Jean Levi's 511 slim"), item("b", "Pull")], [seen("1", "Jean Levi's 511 slim", "Vendu"), seen("3", "Jean Levi's 511 slim", "Brouillon"), seen("2", "Pull")])).toEqual([]);
  });
});

describe("cleanCloset", () => {
  it("écarte ce qui n'est pas lisible", () => {
    const ok = seen("1", "Pull");
    expect(cleanCloset([ok, { ...ok, id: "x" }, { ...ok, id: "2", views: -1 }, { ...ok, id: "3", at: now - 40 * 86_400_000 }, null], now)).toEqual([ok]);
    expect(cleanCloset("non", now)).toEqual([]);
  });
  it("lit le numéro dans l'adresse", () => {
    expect(vintedIdOf("https://www.vinted.fr/items/123-pull")).toBe("123");
    expect(vintedIdOf(null)).toBeNull();
  });
});

describe("closetShop", () => {
  const s = (name: string, vintedMemberId: string | null, active: boolean) => ({ name, vintedMemberId, active });
  it("range dans la boutique du compte, jamais dans une autre", () => {
    const b2 = s("Boutique 2", "9", false);
    expect(closetShop("5", [s("Boutique 1", "5", true), b2])).toBe("ici");
    expect(closetShop("9", [s("Boutique 1", "5", true), b2])).toBe(b2);
    expect(closetShop("7", [s("Boutique 1", "5", true)])).toBeNull();
    expect(closetShop("7", [s("Boutique 1", null, true), b2])).toBeNull();
  });
  it("une seule boutique pas encore reliée : c'est la sienne", () => {
    expect(closetShop("5", [s("Boutique 1", null, true)])).toBe("ici");
    expect(closetShop("5", [])).toBe("ici");
  });
});
