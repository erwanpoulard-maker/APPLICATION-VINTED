import { readFileSync } from "node:fs";
import { join } from "node:path";
import { runInNewContext } from "node:vm";
import { describe, expect, it } from "vitest";

/** Les scripts de l'extension, chargés tels quels (comme Chrome les charge). */
function load(...files: string[]): Record<string, unknown> {
  const ctx: Record<string, unknown> = { URL };
  ctx.self = ctx;
  for (const file of files) runInNewContext(readFileSync(join(process.cwd(), "extension", file), "utf8"), ctx, { filename: file });
  return ctx;
}

type Product = { id: string; title: string; price: string; url: string; image: string; sales: string; rating: number | null; reviews: number | null; specs: string; local: boolean };
type State = { etat: string; raison: string; i: number; total: number; nouveaux?: number; recherches: { mots: string; nom: string; trouves: number | null }[] };
type Scan = { count: (t: unknown) => number | null; sales: (t: unknown) => string; fromStore: (s: unknown, origin: string) => Product[] };
type Chasse = {
  MAX_SEARCHES: number;
  searchUrl: (w: string) => string;
  active: (s: State | null) => boolean;
  create: (r: unknown, origin: string, now: number) => State | null;
  read: (s: State, msg: object, fresh: number, now: number) => State;
  next: (s: State, i: number, now: number) => State;
  stop: (s: State, why: string, now: number) => State;
  merge: (list: object[], products: object[]) => { list: { id: string; price?: string; specs?: string }[]; added: number };
  clean: (raw: unknown) => Product[];
};

const S = load("temu-parse.js", "temu-scan.js").VendiaTemuScan as Scan;
const C = load("chasse.js").VendiaChasse as Chasse;
const plain = <T>(v: T): T => JSON.parse(JSON.stringify(v));

/** Un résultat de recherche, avec les mêmes champs que la vraie page Temu (relevés le 28 décembre 2026). */
const goods = (over: object = {}) => ({
  data: {
    goodsId: 609335514075680,
    title: "Manteau Long Victoria - Col Montant Modulable, Ceinture Amovible",
    seoLinkUrl: "/fr/manteau-long-g-609335514075680.html?_x=1",
    priceInfo: { currency: "EUR", priceStr: "23,89€", price: 2389 },
    salesTip: "1K+ ventes",
    salesNum: "1K+",
    comment: { goodsScore: 4.6, commentNumTips: "2 486" },
    wareHouseType: 1,
    thumbUrl: "https://img-eu.kwcdn.com/a/b.jpeg?imageView2/2/w/800",
    ...over,
  },
});

describe("lecture d'une page de résultats Temu", () => {
  it("garde le nom, le prix, la photo, le lien et les ventes", () => {
    expect(plain(S.fromStore({ goodsList: [goods()] }, "https://www.temu.com"))).toEqual([
      {
        id: "609335514075680",
        title: "Manteau Long Victoria - Col Montant Modulable, Ceinture Amovible",
        url: "https://www.temu.com/fr/manteau-long-g-609335514075680.html",
        image: "https://img-eu.kwcdn.com/a/b.jpeg",
        price: "23.89",
        sales: "1 000+ ventes",
        rating: 4.6,
        reviews: 2486,
        specs: "",
        local: true,
      },
    ]);
  });
  it("lit les nombres comme Temu les écrit", () => {
    expect(["8.7K+", "1 000+", "2 486", "179", "", null].map((t) => S.count(t))).toEqual([8700, 1000, 2486, 179, null, null]);
    expect([S.sales("19K+ ventes"), S.sales("23 ventes"), S.sales("")]).toEqual(["19 000+ ventes", "23 ventes", ""]);
  });
  it("ne garde ni adresse étrangère, ni prix dans une autre monnaie, ni article illisible", () => {
    const [p] = S.fromStore({ goodsList: [goods({ seoLinkUrl: "https://exemple.fr/x-g-609335514075680.html", priceInfo: { currency: "USD", priceStr: "$23.89", price: 2389 }, wareHouseType: 0 })] }, "https://www.temu.com");
    expect([p.url, p.price, p.local]).toEqual(["", "", false]);
    expect(S.fromStore({ goodsList: [goods({ title: "" }), null, {}] }, "https://www.temu.com")).toHaveLength(0);
    expect(S.fromStore({}, "https://www.temu.com")).toHaveLength(0);
  });
});

describe("recherche lancée depuis Vendia", () => {
  const start = (n = 3) => C.create(Array.from({ length: n }, (_, k) => ({ mots: `manteau ${k}`, nom: `Manteau ${k}` })), "https://application-vinted.vercel.app", 1)!;
  const products = (n: number) => Array.from({ length: n }, (_, k) => ({ id: String(100000 + k) }));

  it("enlève les doublons et les recherches vides, dix au plus", () => {
    expect(C.create([], "o", 1)).toBeNull();
    expect(C.create([{ mots: " " }], "o", 1)).toBeNull();
    expect(C.create([{ mots: "Pull" }, { mots: "pull" }, { mots: "robe" }], "o", 1)!.recherches).toHaveLength(2);
    expect(C.create(Array.from({ length: 30 }, (_, k) => ({ mots: `x ${k}` })), "o", 1)!.recherches).toHaveLength(C.MAX_SEARCHES);
  });

  it("avance d'une recherche à la suivante, puis se termine", () => {
    let s = start(2);
    s = C.read(s, { i: 0, products: products(20) }, 20, 2);
    expect([s.total, s.recherches[0].trouves, s.etat]).toEqual([20, 20, "en_cours"]);
    s = C.next(s, 0, 3);
    expect(s.i).toBe(1);
    // Un message en retard de la page précédente ne compte pas.
    expect(C.next(s, 0, 4)).toBe(s);
    expect(C.read(s, { i: 0, products: products(5) }, 5, 4)).toBe(s);
    s = C.next(C.read(s, { i: 1, products: products(20) }, 3, 5), 1, 6);
    expect([s.etat, s.total, s.nouveaux]).toEqual(["finie", 40, 23]);
    expect(C.active(s)).toBe(false);
  });

  it("s'arrête quand Temu demande une vérification, et reprend une fois la page lisible", () => {
    let s = C.read(start(), { i: 0, probleme: "verification" }, 0, 2);
    expect([s.etat, s.raison]).toEqual(["pause", "verification"]);
    expect(C.next(s, 0, 3)).toBe(s);
    s = C.read(s, { i: 0, products: products(20) }, 20, 4);
    expect([s.etat, s.raison, s.total]).toEqual(["en_cours", "", 20]);
    // La même page relue ne compte pas deux fois.
    expect(C.read(s, { i: 0, products: products(20) }, 0, 5).total).toBe(20);
  });

  it("n'insiste pas après deux recherches sans résultat", () => {
    let s = C.read(start(), { i: 0, products: [] }, 0, 2);
    expect(s.etat).toBe("en_cours");
    s = C.read(C.next(s, 0, 3), { i: 1, products: [] }, 0, 4);
    expect([s.etat, s.raison]).toEqual(["pause", "vide"]);
  });

  it("garde les articles sans doublon, avec le dernier prix lu", () => {
    const r = C.merge([{ id: "1", price: "10.00", specs: "Coton" }, { id: "2" }], [{ id: "1", price: "9.00", specs: "" }, { id: "3" }]);
    expect(r.added).toBe(1);
    expect(r.list.map((p) => p.id)).toEqual(["1", "2", "3"]);
    expect([r.list[0].price, r.list[0].specs]).toEqual(["9.00", "Coton"]);
  });

  it("garde les mots qui ont trouvé l'article, même s'il est noté une autre fois à la main", () => {
    const lu = C.clean([{ id: "609335514075680", title: "Manteau", mots: " manteau  long " }]);
    expect(lu[0]).toMatchObject({ mots: "manteau long" });
    expect(C.merge(lu, C.clean([{ id: "609335514075680", title: "Manteau" }])).list[0]).toMatchObject({ mots: "manteau long" });
  });

  it("n'accepte que des articles lisibles", () => {
    expect(C.clean([{ id: "abc", title: "x" }, { id: "609335514075680", title: "" }, null])).toHaveLength(0);
    expect(C.clean([{ id: "609335514075680", title: "Manteau", local: "oui", rating: "4" }])[0]).toMatchObject({ local: false, rating: null });
  });

  it("cherche sur Temu France, avec les mots seuls", () => {
    expect(C.searchUrl("pull torsadé & laine")).toBe("https://www.temu.com/fr/search_result.html?search_key=pull%20torsad%C3%A9%20%26%20laine");
  });
});
