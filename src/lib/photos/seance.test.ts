import { describe, expect, it } from "vitest";
import type { GarmentInfo } from "@/lib/vision/types";
import { A_VERIFIER } from "@/lib/vision/segments";
import type { EditableGroup } from "./group-edit";
import { aRanger, avecMarque, chronologie, photoAPrendre, question, rangerParHeure, titreDe } from "./seance";

const p = (name: string, heure: string | null = null) => ({
  id: name,
  name,
  date: { takenAt: heure && `2026-12-28T${heure}Z`, source: heure ? ("exif_original" as const) : ("absente" as const), status: heure ? ("ok" as const) : ("absente" as const) },
});
const g = (plus: Partial<EditableGroup> = {}): EditableGroup => ({ key: "a", photoIds: ["1", "2"], confidence: 0.9, source: "vision", notes: [], ...plus });
const info = (plus: Partial<GarmentInfo>): GarmentInfo => ({ type: "pull", audience: null, color: null, brand: null, size: null, material: null, distinctive: null, defects: [], ...plus });

describe("ordre des photos", () => {
  const photos = [p("IMG_10.HEIC"), p("b", "10:05:00"), p("IMG_9.HEIC"), p("a", "10:00:00")];
  it("par heure, puis celles sans heure par leur nom", () => {
    expect(chronologie(photos).map((x) => x.id)).toEqual(["a", "b", "IMG_9.HEIC", "IMG_10.HEIC"]);
  });
  it("seulement celles qui n'ont pas encore leur place", () => {
    expect(aRanger(photos, { groups: [g({ photoIds: ["b"] })], trash: ["IMG_9.HEIC"] }).map((x) => x.id)).toEqual(["a", "IMG_10.HEIC"]);
  });
});

describe("rangement par heure, sans l'IA", () => {
  it("n'oublie aucune photo : celles sans heure restent ensemble, à vérifier", () => {
    const r = rangerParHeure([p("a", "10:00:00"), p("b", "10:00:10"), p("c", "10:05:00"), p("d", "10:05:09"), p("e"), p("f")]);
    expect(r.map((x) => x.photoIds)).toEqual([["a", "b"], ["c", "d"], ["e", "f"]]);
    expect(question(r[2])).toMatch(/pas d’heure/);
  });
});

describe("ce qu'on demande", () => {
  it("rien quand Vendia est sûr, ou quand la personne a déjà regardé", () => {
    expect(question(g())).toBeNull();
    expect(question(g({ confidence: 0.4, touche: true }))).toBeNull();
  });
  it("une raison claire sinon", () => {
    expect(question(g({ confidence: 0.5, photoIds: ["1"] }))).toMatch(/Une seule photo/);
    expect(question(g({ confidence: 0.6, notes: [A_VERIFIER] }))).toMatch(/a réuni/);
    expect(question(g({ confidence: 0.5 }))).toMatch(/hésite/);
    expect(question(g({ confidence: 0.5, source: "date" }))).toMatch(/par heure/);
  });
  it("la photo à reprendre tant que le vêtement est là", () => {
    expect(photoAPrendre(g({ info: info({}), views: { "1": "etiquette_marque", "2": "detail" } }))).toMatch(/en entier/);
    expect(photoAPrendre(g({ info: info({}), views: { "1": "ensemble" } }))).toBeNull();
    expect(photoAPrendre(g({ info: info({}), views: { "1": "detail" }, targetItemId: "x" }))).toBeNull();
  });
});

describe("noms", () => {
  it("le titre de l'annonce, sinon le type et la couleur", () => {
    expect(titreDe(g({ info: info({ title: "Pull torsadé marine" }) }))).toBe("Pull torsadé marine");
    expect(titreDe(g({ info: info({ color: "Marine", brand: "Zara" }) }))).toBe("Pull Zara marine");
    expect(titreDe(g())).toBeNull();
  });
  it("la marque du lot ne remplace jamais celle lue sur l'étiquette", () => {
    const s = avecMarque({ groups: [g({ info: info({ brand: "Levi's" }) }), g({ key: "b" })], trash: [] }, " Zara ");
    expect(s.groups.map((x) => x.info?.brand)).toEqual(["Levi's", "Zara"]);
  });
});
