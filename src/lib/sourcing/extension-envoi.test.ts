import { readFileSync } from "node:fs";
import { join } from "node:path";
import { runInNewContext } from "node:vm";
import { describe, expect, it } from "vitest";

type Objet = { id: string; nom: string; etat: string; source?: string; raison?: string };
type State = { etat: string; raison: string; i: number; objets: Objet[]; prompt: string };
type Envoi = {
  MAX_OBJECTS: number;
  active: (s: State | null) => boolean;
  create: (o: unknown, prompt: unknown, origin: string, now: number, page?: unknown) => State | null;
  textOf: (s: State) => string;
  done: (s: State, i: number, now: number) => State;
  refused: (s: State, i: number, raison: unknown, now: number) => State;
  trouble: (s: State, i: number, raison: string, now: number) => State;
  again: (s: State, now: number) => State;
  next: (s: State, i: number, now: number) => State;
  stop: (s: State, raison: string, now: number) => State;
  view: (s: State | null) => object | null;
};
const ctx: Record<string, unknown> = {};
ctx.self = ctx;
runInNewContext(readFileSync(join(process.cwd(), "extension", "envoi.js"), "utf8"), ctx, { filename: "envoi.js" });
const E = ctx.VendiaEnvoi as Envoi;

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const start = (n = 3) => E.create(Array.from({ length: n }, (_, k) => ({ id: id(k), nom: `Objet ${k}` })), "Mets un fond clair.", "o", 1)!;

describe("envoi à Gemini, lancé depuis Vendia", () => {
  it("rien ne part sans objet valable ni prompt", () => {
    expect(E.create([], "x", "o", 1)).toBeNull();
    expect(E.create([{ id: "pas-un-numéro" }], "x", "o", 1)).toBeNull();
    expect(E.create([{ id: id(1) }], "  ", "o", 1)).toBeNull();
    expect(E.create([{ id: id(1) }], null, "o", 1)).toBeNull();
  });

  it("garde le prompt mot pour mot, cinquante objets au plus, sans doublon", () => {
    const prompt = "  Fond en bois.\n\nGarde l’objet  exactement pareil. ";
    expect(E.create([{ id: id(1) }], prompt, "o", 1)!.prompt).toBe(prompt);
    expect(E.create([{ id: id(1) }, { id: id(1) }], "x", "o", 1)!.objets).toHaveLength(1);
    expect(start(60).objets).toHaveLength(E.MAX_OBJECTS);
  });

  it("dit quand c'est une de vos photos ; toute autre source est ignorée", () => {
    const s = E.create([{ id: id(1), source: "photo" }, { id: id(2), source: "ailleurs" }, { id: id(3) }], "x", "o", 1)!;
    expect(s.objets.map((o) => o.source)).toEqual(["photo", undefined, undefined]);
  });

  it("photo mannequin : deux photos au plus, le texte de l'article, et le retour à la bonne page", () => {
    const objet = { id: id(1), nom: "Jean", source: "mannequin", photos: [id(7), "non", id(8), id(9)], texte: "Porte ce jean.\n- Entrejambe : 80 cm" };
    const s = E.create([objet, { ...objet, id: id(2), photos: [] }, { ...objet, id: id(3), texte: " " }], "x", "o", 1, "/articles/mannequin?d=A-0001,A-0002")!;
    expect(s.objets).toHaveLength(1);
    expect(s.objets[0]).toMatchObject({ source: "mannequin", photos: [id(7), id(8)] });
    expect([E.textOf(s), E.textOf(start())]).toEqual([objet.texte, "Mets un fond clair."]);
    expect(JSON.stringify(E.view(s))).not.toContain("Entrejambe");
    const page = (p: unknown) => (E.create([objet], "x", "o", 1, p) as State & { page: string }).page;
    expect([page("/articles/mannequin?d=A-0001"), page("https://ailleurs"), page("//ailleurs")]).toEqual(["/articles/mannequin?d=A-0001", "/recherche/mise-en-vente", "/recherche/mise-en-vente"]);
  });

  it("passe d'un objet à l'autre, puis se termine", () => {
    let s = E.done(start(2), 0, 2);
    s = E.next(s, 0, 3);
    expect([s.i, s.objets[0].etat]).toEqual([1, "fait"]);
    // Un message en retard de l'objet précédent ne compte pas.
    expect(E.next(s, 0, 4)).toBe(s);
    expect(E.done(s, 0, 4)).toBe(s);
    s = E.next(E.done(s, 1, 5), 1, 6);
    expect([s.etat, E.active(s)]).toEqual(["finie", false]);
  });

  it("image écartée : c'est dit, avec la raison, et on continue", () => {
    const s = E.refused(start(2), 0, "la couleur a changé", 2);
    expect(s.objets[0]).toMatchObject({ etat: "refusee", raison: "la couleur a changé" });
    expect(E.next(s, 0, 3).i).toBe(1);
  });

  it("Gemini demande une connexion : pause, et rien ne part tant que vous n'avez pas repris", () => {
    const s = E.trouble(start(), 0, "connexion", 2);
    expect([s.etat, s.raison]).toEqual(["pause", "connexion"]);
    expect(E.next(s, 0, 3)).toBe(s);
    expect(E.again(s, 4)).toMatchObject({ etat: "en_cours", i: 0 });
  });

  it("une réponse sans image : la suite ; deux de suite, ou la dernière : pause", () => {
    let s = E.trouble(start(3), 0, "sans_image", 2);
    expect(s.etat).toBe("en_cours");
    s = E.trouble(E.next(s, 0, 3), 1, "sans_image", 4);
    expect([s.etat, s.raison]).toEqual(["pause", "sans_image"]);
    expect(E.trouble(start(1), 0, "sans_image", 2).etat).toBe("pause");
  });

  it("la page ne reçoit ni le prompt ni les onglets", () => {
    expect(Object.keys(E.view(start())!)).toEqual(["id", "etat", "raison", "i", "at", "objets"]);
    expect(E.view(null)).toBeNull();
  });
});
