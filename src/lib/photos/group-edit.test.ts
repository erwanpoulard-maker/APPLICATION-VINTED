import { describe, expect, it } from "vitest";
import {
  decrire, describeGarment, mergeInto, mergeWithPrevious, moveMany, movePhoto, newGroupFrom, numeroter, principaleDabord, restorePhoto,
  reprendreNumeros, reunirDoublons, setMain, splitAt, toutReunir, trashMany, trashPhoto, valider, viser, type EditableGroup, type GroupingState,
} from "./group-edit";
import type { GarmentInfo } from "@/lib/vision/types";

const state = (): GroupingState => ({
  groups: [
    { key: "a", photoIds: ["1", "2", "3"], confidence: 0.4, source: "date", notes: ["x"] },
    { key: "b", photoIds: ["4", "5"], confidence: 0.9, source: "vision", notes: [] },
  ],
  trash: [],
});
const ids = (s: GroupingState) => s.groups.map((g) => g.photoIds);

describe("corrections des groupes", () => {
  it("déplace une photo devant une autre", () => {
    const s = movePhoto(state(), "3", "b", "4");
    expect(ids(s)).toEqual([["1", "2"], ["3", "4", "5"]]);
    expect(s.groups.every((g) => g.touche && g.confidence === 1 && g.relire)).toBe(true);
  });

  it("changer l'ordre des photos ne fait rien relire", () => {
    const s = movePhoto(state(), "3", "a", "1");
    expect(ids(s)[0]).toEqual(["3", "1", "2"]);
    expect(s.groups[0].relire).toBeUndefined();
  });

  it("supprime un groupe devenu vide", () => {
    let s = movePhoto(state(), "4", "a");
    s = movePhoto(s, "5", "a");
    expect(ids(s)).toEqual([["1", "2", "3", "4", "5"]]);
  });

  it("sépare un groupe en deux vêtements", () => {
    const s = splitAt(state(), "2");
    expect(ids(s)).toEqual([["1"], ["2", "3"], ["4", "5"]]);
  });

  it("fusionne deux groupes", () => {
    expect(ids(mergeWithPrevious(state(), "b"))).toEqual([["1", "2", "3", "4", "5"]]);
  });

  it("garde le numéro tapé quand on sépare ou qu'on réunit", () => {
    const s = numeroter(state(), "a", "1.1");
    expect(s.groups.map((g) => g.numero)).toEqual(["1.1", undefined]);
    expect(splitAt(s, "2").groups.map((g) => g.numero)).toEqual(["1.1", undefined, undefined]);
    expect(mergeWithPrevious(s, "b").groups[0].numero).toBe("1.1");
    expect(mergeInto(numeroter(state(), "b", "1.2"), "b", "a").groups[0].numero).toBe("1.2");
    expect(numeroter(s, "a", null).groups[0].numero).toBeNull();
  });

  it("met à la corbeille puis restaure au bon endroit", () => {
    let s = trashPhoto(state(), "4");
    expect(s.trash).toEqual(["4"]);
    expect(ids(s)).toEqual([["1", "2", "3"], ["5"]]);
    s = restorePhoto(s, "4", ["1", "2", "3", "4", "5"]);
    expect(s.trash).toEqual([]);
    expect(ids(s)).toEqual([["1", "2", "3", "4"], ["5"]]);
  });

  it("choisit la photo principale", () => {
    expect(ids(setMain(state(), "3"))[0]).toEqual(["3", "1", "2"]);
  });

  it("résume un vêtement reconnu", () => {
    expect(
      describeGarment({ type: "t-shirt", audience: "homme", color: "vert", brand: "Bisbee", size: "M", material: null, distinctive: null, defects: [] }),
    ).toBe("T-shirt vert · Bisbee · taille M");
  });
});

const info = (plus: Partial<GarmentInfo>): GarmentInfo => ({ type: "vêtement", audience: null, color: null, brand: null, size: null, material: null, distinctive: null, defects: [], ...plus });

describe("la description suit les photos", () => {
  const g = (key: string, photoIds: string[], plus: Partial<EditableGroup> = {}): EditableGroup => ({ key, photoIds, confidence: 0.8, source: "vision", notes: [], ...plus });
  const pull = info({ type: "pull", color: "marine" });
  const etiquette = info({ brand: "Tommy Hilfiger", size: "S" });

  it("l'étiquette glissée dans le pull lui apporte sa marque et sa taille", () => {
    const s: GroupingState = { groups: [g("a", ["1", "2"], { info: pull }), g("b", ["3"], { info: etiquette, views: { "3": "etiquette_marque" } })], trash: [] };
    for (const suite of [movePhoto(s, "3", "a"), mergeInto(s, "b", "a"), mergeWithPrevious(s, "b"), toutReunir(s)]) {
      expect(ids(suite)).toEqual([["1", "2", "3"]]);
      expect(suite.groups[0].info).toMatchObject({ type: "pull", color: "marine", brand: "Tommy Hilfiger", size: "S" });
      expect(suite.groups[0].views).toEqual({ "3": "etiquette_marque" });
      expect(suite.groups[0].relire).toBe(false);
    }
  });

  it("un vêtement séparé en deux est relu des deux côtés", () => {
    const s = splitAt({ groups: [g("a", ["1", "2", "3"], { info: pull, views: { "3": "dos" } })], trash: [] }, "3");
    expect(s.groups.map((x) => x.relire)).toEqual([true, true]);
    expect(s.groups[1].views).toEqual({ "3": "dos" });
    expect(s.groups[1].info).toBeUndefined();
    const lu = decrire(s, s.groups[1].key, ["3"], { info: info({ type: "jean" }) });
    expect(lu.groups[1]).toMatchObject({ relire: false, info: { type: "jean" } });
    // Les photos ont encore bougé pendant la lecture : la réponse ne vaut plus rien.
    expect(decrire(s, s.groups[0].key, ["1", "2", "9"], { info: info({ type: "jean" }) }).groups[0]).toMatchObject({ relire: true, info: { type: "pull" } });
    // L'IA n'a pas répondu : on garde l'ancienne description, et on n'insiste pas.
    expect(decrire(s, s.groups[0].key, ["2", "1"]).groups[0]).toMatchObject({ relire: false, info: { type: "pull" } });
  });

  it("deux groupes rangés dans le même article n'en font qu'un", () => {
    const s: GroupingState = { groups: [g("a", ["1"]), g("b", ["2"])], trash: [] };
    const un = viser(s, "a", "article");
    expect(un.groups[0].targetItemId).toBe("article");
    expect(viser(un, "b", "article").groups).toMatchObject([{ photoIds: ["1", "2"], targetItemId: "article" }]);
    expect(viser(un, "a", null).groups[0].targetItemId).toBeNull();
  });

  it("la photo principale est le vêtement entier, pas l'étiquette", () => {
    expect(principaleDabord({ photoIds: ["1", "2", "3"], views: { "1": "etiquette_marque", "2": "ensemble", "3": "dos" } }).photoIds).toEqual(["2", "1", "3"]);
    expect(principaleDabord({ photoIds: ["1", "2"], views: { "1": "ensemble", "2": "ensemble" } }).photoIds).toEqual(["1", "2"]);
    expect(principaleDabord({ photoIds: ["1", "2"], views: { "1": "detail" } }).photoIds).toEqual(["1", "2"]);
  });
});

describe("deuxième lecture", () => {
  const g = (key: string, photoIds: string[], plus: Partial<EditableGroup> = {}): EditableGroup => ({ key, photoIds, confidence: 0.8, source: "vision", notes: [], ...plus });
  const s = (plus: Partial<EditableGroup> = {}, versPlus: Partial<EditableGroup> = {}): GroupingState => ({ groups: [g("a", ["1", "2"], versPlus), g("b", ["3"], plus), g("c", ["4", "5"])], trash: [] });
  const vers = (de: string, confidence: number) => [{ de, vers: "a", confidence }];

  it("range la photo seule d'office, et demande de vérifier", () => {
    const r = reunirDoublons(s(), vers("b", 0.75));
    expect(ids(r.state)).toEqual([["1", "2", "3"], ["4", "5"]]);
    expect(r.state.groups[0].confidence).toBeLessThan(0.7);
    expect(r.faits).toHaveLength(1);
  });

  it("deux vêtements complets : seulement si l'IA est presque certaine", () => {
    expect(reunirDoublons(s(), vers("c", 0.85)).faits).toEqual([]);
    expect(ids(reunirDoublons(s(), vers("c", 0.95)).state)).toEqual([["1", "2", "4", "5"], ["3"]]);
  });

  it("ne touche ni à ce qui est rangé à la main, ni à ce qui porte déjà un numéro", () => {
    expect(reunirDoublons(s({ numero: "A21" }), vers("b", 0.99)).faits).toEqual([]);
    expect(reunirDoublons(valider(s(), "b"), vers("b", 0.99)).faits).toEqual([]);
    expect(reunirDoublons(s({}, { touche: true }), vers("b", 0.99)).faits).toEqual([]);
    // Un numéro déjà tapé sur le vêtement complet n'empêche pas d'y ajouter la photo oubliée.
    expect(reunirDoublons(s({}, { numero: "A21" }), vers("b", 0.99)).state.groups[0].numero).toBe("A21");
  });
});

describe("ranger de nouveau", () => {
  const g = (key: string, photoIds: string[], numero?: string): EditableGroup => ({ key, photoIds, confidence: 0.9, source: "vision", notes: [], numero });

  it("chaque numéro déjà tapé suit la photo principale de son vêtement", () => {
    const avant = [g("a", ["1", "2"], "1.1"), g("b", ["3", "4"]), g("c", ["5"], "1.3")];
    expect(reprendreNumeros(avant, [g("x", ["5", "4"]), g("y", ["2", "3"]), g("z", ["1"])]).map((x) => x.numero)).toEqual(["1.3", undefined, "1.1"]);
  });

  it("deux vêtements numérotés réunis gardent le premier numéro", () => {
    expect(reprendreNumeros([g("a", ["1"], "1.1"), g("b", ["2"], "1.2")], [g("x", ["1", "2"])]).map((x) => x.numero)).toEqual(["1.1"]);
  });
});

describe("vêtements photographiés dans le désordre", () => {
  const g = (key: string) => ({ key, photoIds: [`${key}1`, `${key}2`], confidence: 0.9, source: "vision" as const, notes: [] });

  it("fusionne deux groupes non voisins", () => {
    const state: GroupingState = { groups: [g("a"), g("b"), g("c")], trash: [] };
    const next = mergeInto(state, "c", "a");
    expect(next.groups.map((x) => x.key)).toEqual(["a", "b"]);
    expect(next.groups[0].photoIds).toEqual(["a1", "a2", "c1", "c2"]);
  });
});

describe("plusieurs photos à la fois", () => {
  const g = (key: string, ids: string[]) => ({ key, photoIds: ids, confidence: 0.9, source: "vision" as const, notes: [] });
  const state: GroupingState = { groups: [g("a", ["1", "2", "3"]), g("b", ["4", "5"]), g("c", ["6"])], trash: [] };

  it("déplace une sélection vers un vêtement", () => {
    const next = moveMany(state, ["2", "6"], "b");
    expect(next.groups.map((x) => x.photoIds)).toEqual([["1", "3"], ["4", "5", "2", "6"]]);
  });

  it("met une sélection à la corbeille", () => {
    const next = trashMany(state, ["1", "4"]);
    expect(next.trash).toEqual(["1", "4"]);
    expect(next.groups[0].photoIds).toEqual(["2", "3"]);
  });

  it("fait un nouveau vêtement juste après celui d'origine", () => {
    const next = newGroupFrom(state, ["2", "3"]);
    expect(next.groups.map((x) => x.photoIds)).toEqual([["1"], ["2", "3"], ["4", "5"], ["6"]]);
  });
});
