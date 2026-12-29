import { readFileSync } from "node:fs";
import { join } from "node:path";
import { runInNewContext } from "node:vm";
import { describe, expect, it } from "vitest";
import { evaluate, type Page, type ReadPage } from "./evaluate";
import { parseResults } from "./page";

/** Les scripts de l'extension, chargés tels quels (comme Chrome les charge). */
function load<T>(file: string, name: string): T {
  const ctx: Record<string, unknown> = {};
  ctx.self = ctx;
  runInNewContext(readFileSync(join(process.cwd(), "extension", file), "utf8"), ctx, { filename: file });
  return ctx[name] as T;
}

type Parse = {
  rawDataFrom: (t: string) => { store?: unknown } | null;
  fromStore: (s: unknown) => Page & { code?: number | null };
  fromHtml: (h: string, url: string) => Page & { code?: number | null };
  goodsIdOf: (u: string) => string | null;
  centsFromText: (t: string) => number | null;
  chosenState: (p: Page, c: Record<string, string>) => string | null;
};
type Plan = {
  HOUR: number;
  dueAt: (p: { id: string; hours?: number }, last: number) => number;
  nextDue: (list: { id: string; url: string; hours?: number; checkedAt?: string | null }[], local: Record<string, number>, now: number) => { id: string } | null;
  retryMark: (p: { id: string; hours?: number }, now: number, delay: number) => number;
  everyMs: (p: object) => number;
  mayRead: (s: { lastTemuAt?: number; reads?: number[]; slowUntil?: number }, limits: { spacingMs: number; hourlyCap: number }, now: number) => boolean;
  late: (p: { id?: string; url?: string; checkedAt?: string | null; hours?: number }, now: number) => boolean;
};

const P = load<Parse>("temu-parse.js", "VendiaTemuParse");
const Plan = load<Plan>("stock-plan.js", "VendiaStockPlan");

const sku = (id: number, taille: string, onsale: number, stock: number | undefined, price = "8,49 €") => ({
  skuId: id,
  specs: [
    { specKey: "Couleur", specValue: "Noir" },
    { specKey: "Taille", specValue: taille },
  ],
  isOnsale: onsale,
  ...(stock === undefined ? {} : { stockQuantity: stock }),
  salePriceStr: price,
});
const store = {
  goods: { goodsId: "601099512345678", goodsName: "Pull col roulé {chaud} \"doux\"", isOnsale: 1, status: 1 },
  sku: [sku(1, "S", 1, 12), sku(2, "M", 1, 3), sku(3, "L", 0, 0), sku(4, "XL", 1, undefined, "9,99 €")],
};
const html = (s: unknown, extra = "") => `<!doctype html><html><head><script>var a = {x: "}"};</script><script>window.rawData=${JSON.stringify({ store: s })}${extra};</script></head><body></body></html>`;

describe("lecture d'une page produit Temu (extension)", () => {
  it("lit les variantes, leur disponibilité, leur stock et leur prix", () => {
    const page = P.fromHtml(html(store), "https://www.temu.com/fr/pull-g-601099512345678.html");
    expect(page).toMatchObject({ ok: true, removed: false, available: true, goodsId: "601099512345678", priceCents: 849 });
    if (!page.ok) throw new Error("page illisible");
    expect(page.title).toBe('Pull col roulé {chaud} "doux"');
    expect(page.variants.map((v) => [v.specs.Taille, v.available, v.left, v.priceCents])).toEqual([
      ["S", true, 12, 849],
      ["M", true, 3, 849],
      ["L", false, 0, 849],
      ["XL", true, null, 999],
    ]);
  });

  it("supporte « \\u002F », « undefined » et les accolades dans les textes", () => {
    const text = '<script>window.rawData={"store":{"goods":{"goodsId":"601099512345678","goodsName":"A } b","isOnsale":1,"thumb":"https:\\u002F\\u002Fimg.kwcdn.com\\u002Fa.jpg","x":undefined},"sku":[]}};</script>';
    const raw = P.rawDataFrom(text) as { store: { goods: { thumb: string } } };
    expect(raw.store.goods.thumb).toBe("https://img.kwcdn.com/a.jpg");
    expect(P.fromHtml(text, "")).toMatchObject({ ok: true, available: true, variants: [] });
  });

  it("produit retiré, pas vendu en France, vérification, connexion, page vide", () => {
    expect(P.fromStore({ error: { errorCode: 49001 } })).toMatchObject({ ok: true, removed: true, available: false });
    expect(P.fromStore({ ...store, goods: { ...store.goods, status: 7 } })).toMatchObject({ ok: true, available: false });
    expect(P.fromStore({ error: { errorCode: 54001 } })).toMatchObject({ ok: false, problem: "verification" });
    expect(P.fromStore({ error: { errorCode: 40001 } })).toMatchObject({ ok: false, problem: "connexion" });
    expect(P.fromHtml("<html><body><div id=app></div></body></html>", "https://www.temu.com/login.html?from=x")).toMatchObject({ ok: false, problem: "connexion" });
    expect(P.fromHtml("<html></html>", "https://www.temu.com/bgn_verification.html")).toMatchObject({ ok: false, problem: "verification" });
    // Le mot « captcha » dans les scripts d'une page normale ne suffit pas à conclure.
    expect(P.fromHtml('<script src="captcha.js"></script>', "https://www.temu.com/fr/pull-g-601099512345678.html")).toMatchObject({ ok: false, problem: "illisible" });
  });

  it("prix affichés", () => {
    expect(P.centsFromText("8,49 €")).toBe(849);
    expect(P.centsFromText("€12.99")).toBe(1299);
    expect(P.centsFromText("1 234,50 €")).toBe(123450);
    expect(P.centsFromText("1.234,50 €")).toBe(123450);
    expect(P.centsFromText("gratuit")).toBeNull();
  });

  it("numéro du produit dans l'adresse", () => {
    expect(P.goodsIdOf("https://www.temu.com/fr/pull-g-601099512345678.html?x=1")).toBe("601099512345678");
    expect(P.goodsIdOf("https://www.temu.com/goods.html?goods_id=601099512345678")).toBe("601099512345678");
    expect(P.goodsIdOf("https://www.temu.com/fr")).toBeNull();
  });

  it("même verdict dans l'extension et dans Vendia, et Vendia accepte ce que l'extension envoie", () => {
    const pages: Page[] = [
      P.fromStore(store),
      P.fromStore({ ...store, goods: { ...store.goods, status: 7 } }),
      P.fromStore({ error: { errorCode: 49001 } }),
      P.fromStore({ goods: { goodsId: "1", goodsName: "x", isOnsale: 1 }, sku: [] }),
      P.fromStore({ ...store, sku: store.sku.map((s) => ({ ...s, specs: [{ specKey: "Size", specValue: s.specs[1].specValue }] })) }),
    ];
    const choices: Record<string, string>[] = [{}, { Taille: "S" }, { Taille: "M" }, { Taille: "L" }, { Taille: "XL" }, { Couleur: "Noir", Taille: "L" }, { "*": "m" }, { Taille: "M (38)" }];
    for (const page of pages) {
      if (!page.ok) throw new Error("page illisible");
      const [sent] = parseResults({ results: [{ id: "3f1c2b8e-1d2a-4c55-9e0f-1a2b3c4d5e6f", at: 1, page: JSON.parse(JSON.stringify(page)) }] });
      expect(sent?.page.ok).toBe(true);
      for (const choice of choices) expect(P.chosenState(page, choice)).toBe(evaluate(sent.page as ReadPage, choice).state);
    }
    expect(P.chosenState(P.fromStore(store), { Taille: "M" })).toBe("stock_faible");
    expect(P.chosenState(P.fromStore(store), { Taille: "L" })).toBe("taille_epuisee");
  });
});

describe("calendrier des vérifications (extension)", () => {
  const H = 3600e3;
  it("jamais vérifié : tout de suite ; sinon après l'intervalle (un peu avancé, jamais en retard)", () => {
    const p = { id: "a", url: "u", hours: 6 };
    expect(Plan.dueAt(p, 0)).toBe(0);
    const due = Plan.dueAt(p, 1_000_000);
    expect(due).toBeLessThanOrEqual(1_000_000 + 6 * H);
    expect(due).toBeGreaterThanOrEqual(1_000_000 + 6 * H * 0.9);
  });
  it("le plus en retard d'abord ; rien si tout est à jour", () => {
    const now = 100 * H;
    const list = [
      { id: "frais", url: "u", hours: 6, checkedAt: new Date(now - H).toISOString() },
      { id: "vieux", url: "u", hours: 6, checkedAt: new Date(now - 20 * H).toISOString() },
      { id: "jamais", url: "u", hours: 6, checkedAt: null },
    ];
    expect(Plan.nextDue(list, {}, now)?.id).toBe("jamais");
    expect(Plan.nextDue(list.slice(0, 2), {}, now)?.id).toBe("vieux");
    expect(Plan.nextDue(list.slice(0, 2), { vieux: now - 10 * 60e3 }, now)).toBeNull();
  });
  it("réessai après le délai demandé", () => {
    const p = { id: "a", url: "u", hours: 6 };
    const now = 100 * H;
    const mark = Plan.retryMark(p, now, 30 * 60e3);
    expect(Plan.nextDue([p], { a: mark }, now + 29 * 60e3)).toBeNull();
    expect(Plan.nextDue([p], { a: mark }, now + 31 * 60e3)?.id).toBe("a");
  });
  it("sans réglage : toutes les heures", () => {
    expect(Plan.everyMs({ id: "a", url: "u" })).toBe(H);
  });
  it("une page toutes les 3 minutes au plus, 10 par heure, deux fois moins après une vérification", () => {
    const limites = { spacingMs: 3 * 60e3, hourlyCap: 10 };
    const now = 100 * H;
    const min = 60e3;
    expect(Plan.mayRead({}, limites, now)).toBe(true);
    expect(Plan.mayRead({ lastTemuAt: now - 2 * min }, limites, now)).toBe(false);
    expect(Plan.mayRead({ lastTemuAt: now - 3 * min }, limites, now)).toBe(true);
    const reads = (n: number) => Array.from({ length: n }, (_, k) => now - (k + 1) * 5 * min);
    expect(Plan.mayRead({ lastTemuAt: now - 5 * min, reads: reads(9) }, limites, now)).toBe(true);
    expect(Plan.mayRead({ lastTemuAt: now - 5 * min, reads: reads(10) }, limites, now)).toBe(false);
    // Les lectures de plus d'une heure ne comptent plus.
    expect(Plan.mayRead({ lastTemuAt: now - 61 * min, reads: Array(10).fill(now - 61 * min) }, limites, now)).toBe(true);
    const ralenti = { slowUntil: now + H };
    expect(Plan.mayRead({ ...ralenti, lastTemuAt: now - 4 * min }, limites, now)).toBe(false);
    expect(Plan.mayRead({ ...ralenti, lastTemuAt: now - 6 * min }, limites, now)).toBe(true);
    expect(Plan.mayRead({ ...ralenti, lastTemuAt: now - 6 * min, reads: reads(5) }, limites, now)).toBe(false);
  });
  it("très en retard : jamais lu, ou pas depuis deux intervalles", () => {
    const now = 100 * H;
    const p = (heures: number) => ({ id: "a", url: "u", hours: 1, checkedAt: new Date(now - heures * H).toISOString() });
    expect(Plan.late({ id: "a", url: "u", hours: 1, checkedAt: null }, now)).toBe(true);
    expect(Plan.late(p(1.5), now)).toBe(false);
    expect(Plan.late(p(2.1), now)).toBe(true);
  });
});
