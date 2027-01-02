import { describe, expect, it } from "vitest";
import { aRegarder, avantArriere, lireApercus, lireDemande, PROMPT_MANNEQUIN, sansMannequin, texteMannequin } from "./mannequin";
import { isMannequin, retouchState } from "./retouch";

const jean = { categoryKey: "h.vet.jeans", marque: "Levi's", taille: "W33 - 42FR", couleur: "Bleu", mesures: [{ label: "Tour de taille", cm: 41.5 }, { label: "Entrejambe", cm: 80 }] };
const v = (id: string, view: string | null) => ({ id, view });

describe("photo mannequin", () => {
  it("garde le prompt mot pour mot, puis ajoute la taille et les mesures", () => {
    const t = texteMannequin("Mon  prompt.\n", jean);
    expect(t.startsWith("Mon  prompt.\n\nCe vêtement")).toBe(true);
    for (const l of ["- Marque : Levi's", "- Taille : W33 - 42FR", "- Tour de taille : 41,5 cm", "- Entrejambe : 80 cm", "- Genre / catégorie : homme adulte"]) expect(t).toContain(l);
    expect(PROMPT_MANNEQUIN).toContain("adulte");
  });

  it("les vêtements, hors lingerie, pyjamas et maillots de bain", () => {
    expect(sansMannequin("h.vet.jeans")).toBeNull();
    expect(sansMannequin("h.vet.sport.maillots")).toBeNull();
    for (const k of ["e.garcons.pantalons_et_shorts.jeans", "e.filles.vetements_d_exterieur.vestes.doudounes", "e.filles.pantalons_et_shorts"]) expect(sansMannequin(k), k).toBeNull();
    expect(texteMannequin("P", { ...jean, categoryKey: "e.garcons.pantalons_et_shorts.jeans" })).toContain("- Genre / catégorie : enfant homme");
    for (const k of [null, "e.garcons", "e.filles.sous_vetements", "e.filles.equipements_de_natation", "e.garcons.pyjamas", "e.filles.pantalons_et_shorts.leggings", "e.garcons.bebe_garcons", "f.vet.lingerie.culottes", "f.vet.maillots", "h.vet.maillots", "h.vet.sous_vetements", "h.vet.pyjamas"]) expect(sansMannequin(k), String(k)).not.toBeNull();
  });

  it("trouve l'avant et l'arrière, jamais une étiquette ni une photo portée", () => {
    expect(avantArriere([v("e", "etiquette_marque"), v("d", "dos"), v("a", "ensemble")])).toEqual({ avant: "a", arriere: "d" });
    expect(avantArriere([v("1", null), v("2", null), v("3", null)])).toEqual({ avant: "1", arriere: "2" });
    expect(avantArriere([v("p", "porte"), v("m", "mesure")])).toEqual({ avant: null, arriere: null });
  });

  it("une photo ajoutée à la main parmi des photos reconnues n'est pas choisie d'office", () => {
    expect(avantArriere([v("a", "ensemble"), v("x", null)])).toEqual({ avant: "a", arriere: null });
    expect(avantArriere([v("d", "dos")])).toEqual({ avant: null, arriere: "d" });
  });

  it("regarde les photos dès qu'il y en a deux", () => {
    expect([[v("a", "ensemble"), v("d", "dos")], [v("a", "ensemble")], [v("x", null), v("y", null)], [v("a", "ensemble"), v("b", "ensemble"), v("d", "dos")]].map(aRegarder)).toEqual([true, false, true, true]);
  });

  it("pantalon long : un petit entrejambe est une hauteur, pas une longueur de jambe", () => {
    const mesures = [{ label: "Longueur", cm: 102 }, { label: "Entrejambe", cm: 24 }];
    const t = texteMannequin("P", { ...jean, mesures });
    expect(t).toContain("- Entrejambe / fourche (de la ceinture à l'entrejambe) : 24 cm\n- Longueur intérieure de la jambe, environ : 78 cm");
    expect(texteMannequin("P", { ...jean, mesures: [{ label: "Longueur", cm: 45 }, { label: "Entrejambe", cm: 15 }] })).toContain("- Entrejambe : 15 cm");
  });

  it("une image IA n'est jamais prise pour une vraie photo retouchée", () => {
    expect([isMannequin({ mannequin: true }), retouchState({ mannequin: true })]).toEqual([true, "none"]);
    expect([isMannequin({ v: 1 }), isMannequin(null)]).toEqual([false, false]);
  });

  it("relit l'aperçu sans croire à sa forme", () => {
    const a = { id: "x", path: "p", thumb: "t" };
    expect([lireApercus(null), lireApercus({ id: "x" }), lireApercus([3, { id: "x" }])]).toEqual([[], [], []]);
    expect(lireApercus({ ...a, differences: ["poche", 3] })).toEqual([{ ...a, at: "", differences: ["poche"] }]);
    expect(lireApercus([a, { ...a, id: "y" }, { ...a, id: "z" }]).map((x) => [x.id, x.differences])).toEqual([["x", null], ["y", null]]);
  });
});

describe("demande du téléphone", () => {
  const d = { demande: true, at: "x", photos: ["a", "b"], pris: null, rate: false };
  it("vit à côté des aperçus sans être prise pour l'un d'eux", () => {
    const raw = [{ id: "i", path: "p", thumb: "t", at: "", differences: null }, d];
    expect(lireDemande(raw)).toEqual(d);
    expect(lireApercus(raw)).toHaveLength(1);
    expect(lireDemande(raw.slice(0, 1))).toBeNull();
  });
});
