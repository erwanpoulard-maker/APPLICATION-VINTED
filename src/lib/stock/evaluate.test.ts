import { describe, expect, it } from "vitest";
import { alertsFor, cleanChoice, evaluate, lienAlerte, optionsOf, sameValue, variantMatches, type ReadPage, type Variant } from "./evaluate";

const v = (specs: Record<string, string>, available: boolean, left: number | null = null, priceCents: number | null = 849): Variant => ({ specs, available, left, priceCents });
const page = (variants: Variant[], extra: Partial<ReadPage> = {}): ReadPage => ({ ok: true, removed: false, available: variants.length ? variants.some((x) => x.available) : true, goodsId: "601099512345678", title: "Pull", priceCents: 849, variants, ...extra });

const pull = page([
  v({ Couleur: "Noir", Taille: "S" }, true, 12),
  v({ Couleur: "Noir", Taille: "M" }, true, 3),
  v({ Couleur: "Noir", Taille: "L" }, false, 0),
  v({ Couleur: "Beige", Taille: "M" }, false, 0),
]);

describe("taille voulue", () => {
  it("reconnaît la même taille écrite autrement", () => {
    expect(sameValue("M", "m")).toBe(true);
    expect(sameValue("M (38)", "M")).toBe(true);
    expect(sameValue("Taille M", "M")).toBe(true);
    expect(sameValue("Écru", "ecru")).toBe(true);
    expect(sameValue("L", "XL")).toBe(false);
  });
  it("cherche la valeur partout si Temu a renommé la caractéristique", () => {
    expect(variantMatches({ Size: "M" }, { Taille: "M" })).toBe(true);
    expect(variantMatches({ Size: "L" }, { Taille: "M" })).toBe(false);
    expect(variantMatches({ Couleur: "Noir", Taille: "M" }, { "*": "noir" })).toBe(true);
  });
  it("nettoie le choix reçu", () => {
    expect(cleanChoice({ Taille: " M ", Couleur: "", x: 3 })).toEqual({ Taille: "M" });
    expect(cleanChoice(["M"])).toEqual({});
    expect(cleanChoice(null)).toEqual({});
  });
});

describe("evaluate", () => {
  it("en stock, presque épuisé, taille épuisée", () => {
    expect(evaluate(pull, { Taille: "S" })).toMatchObject({ state: "en_stock", left: 12 });
    expect(evaluate(pull, { Taille: "M" })).toMatchObject({ state: "stock_faible", left: 3 });
    expect(evaluate(pull, { Taille: "L" })).toMatchObject({ state: "taille_epuisee", left: 0 });
    expect(evaluate(pull, { Couleur: "Beige", Taille: "M" }).state).toBe("taille_epuisee");
  });
  it("sans choix : seul le produit entier compte", () => {
    expect(evaluate(pull, {}).state).toBe("en_stock");
  });
  it("épuisé et retiré", () => {
    expect(evaluate(page([v({ Taille: "M" }, false, 0)]), { Taille: "M" }).state).toBe("epuise");
    expect(evaluate(page([], { available: false }), {}).state).toBe("epuise");
    expect(evaluate(page([], { removed: true, available: false }), {}).state).toBe("retire");
  });
  it("stock inconnu : jamais « presque épuisé »", () => {
    expect(evaluate(page([v({ Taille: "M" }, true, null)]), { Taille: "M" })).toMatchObject({ state: "en_stock", left: null });
  });
  it("produit sans variantes", () => {
    expect(evaluate(page([]), { Taille: "M" }).state).toBe("en_stock");
  });
});

describe("alertsFor", () => {
  it("propose de retirer l'annonce quand elle est en ligne", () => {
    const avant = { state: "en_stock" as const, priceCents: 849 };
    const apres = { state: "taille_epuisee" as const, left: 0, priceCents: 849 };
    expect(alertsFor(avant, apres, { title: "Manteau", choice: { Taille: "M" }, onSale: 1 })[0].body).toBe("« Manteau » n’est plus disponible en M sur Temu. Votre annonce Vinted est en ligne : touchez pour la retirer.");
    expect(alertsFor(avant, apres, { title: "Manteau", choice: { Taille: "M" }, onSale: 0 })[0].body).toContain("Choisissez une autre taille");
  });
  it("mène à la bonne page", () => {
    expect(lienAlerte("epuise", "x")).toBe("/recherche/objet/x");
    expect(lienAlerte("a_recommander", "x")).toBe("/recherche/objet/x");
    expect(lienAlerte("retour", "x")).toBe("/recherche/stock#p-x");
    expect(lienAlerte("surveillance", null)).toBe("/recherche/stock");
  });
  const product = { title: "Pull col roulé", choice: { Taille: "M" } };
  const at = (state: Parameters<typeof alertsFor>[0]["state"], priceCents: number | null = 849) => ({ state, priceCents });
  const next = (state: ReturnType<typeof evaluate>["state"], left: number | null = null, priceCents: number | null = 849) => ({ state, left, priceCents });

  it("premier relevé en stock : rien", () => {
    expect(alertsFor(at("inconnu", null), next("en_stock"), product)).toEqual([]);
  });
  it("taille épuisée : une alerte qui nomme la taille", () => {
    const [a] = alertsFor(at("en_stock"), next("taille_epuisee", 0), product);
    expect(a.kind).toBe("taille_epuisee");
    expect(a.title).toBe("Plus en stock en M");
    expect(a.body).toContain("« Pull col roulé »");
  });
  it("de taille épuisée à épuisé : alerte ; l'inverse : rien", () => {
    expect(alertsFor(at("taille_epuisee"), next("epuise", 0), product).map((a) => a.kind)).toEqual(["epuise"]);
    expect(alertsFor(at("epuise"), next("taille_epuisee", 0), product)).toEqual([]);
    expect(alertsFor(at("epuise"), next("retire"), product).map((a) => a.kind)).toEqual(["retire"]);
  });
  it("déjà épuisé au premier relevé : prévenu tout de suite", () => {
    expect(alertsFor(at("inconnu", null), next("epuise", 0), product).map((a) => a.kind)).toEqual(["epuise"]);
  });
  it("retour en stock", () => {
    const [a] = alertsFor(at("taille_epuisee"), next("stock_faible", 2), product);
    expect(a.kind).toBe("retour");
    expect(a.body).toContain("plus que 2");
  });
  it("presque épuisé, une seule fois", () => {
    expect(alertsFor(at("en_stock"), next("stock_faible", 3), product).map((a) => a.title)).toEqual(["Plus que 3 en stock en M"]);
    expect(alertsFor(at("stock_faible"), next("stock_faible", 2), product)).toEqual([]);
  });
  it("prix qui bouge de 20 % ou plus, seulement en stock", () => {
    expect(alertsFor(at("en_stock", 1000), next("en_stock", null, 1250), product).map((a) => a.kind)).toEqual(["prix"]);
    expect(alertsFor(at("en_stock", 1000), next("en_stock", null, 1100), product)).toEqual([]);
    expect(alertsFor(at("en_stock", 1000), next("taille_epuisee", 0, 1500), product).map((a) => a.kind)).toEqual(["taille_epuisee"]);
  });
});

describe("optionsOf", () => {
  it("chaque valeur avec sa disponibilité et son stock", () => {
    const o = optionsOf(pull.variants);
    expect(o.map((x) => x.name)).toEqual(["Couleur", "Taille"]);
    expect(o[1].values).toEqual([
      { value: "S", available: true, left: 12 },
      { value: "M", available: true, left: 3 },
      { value: "L", available: false, left: 0 },
    ]);
    expect(o[0].values.find((x) => x.value === "Beige")).toEqual({ value: "Beige", available: false, left: 0 });
  });
});
