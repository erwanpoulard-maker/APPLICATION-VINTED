import { describe, expect, it } from "vitest";
import { cadreDe, credible, nettoyer, opacite, reunir, type Masque } from "./masque";
import { cheminDecoupe } from "./chemin";

const W = 40;
const vide = (): Masque => ({ w: W, h: W, v: new Float32Array(W * W) });
function bloc(m: Masque, x0: number, y0: number, x1: number, y1: number, a = 1) {
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) m.v[y * m.w + x] = a;
}
const at = (m: Masque, x: number, y: number) => m.v[y * m.w + x];

describe("découpe d'un vêtement", () => {
  it("retire le cadre accroché au mur et garde le vêtement", () => {
    const m = vide();
    bloc(m, 10, 12, 30, 34);
    bloc(m, 14, 0, 26, 6);
    const { masque, part } = nettoyer(m);
    expect(at(masque, 20, 20)).toBe(1);
    expect(at(masque, 20, 3)).toBe(0);
    expect(credible(part)).toBe(true);
  });
  it("garde les deux pièces d'un ensemble", () => {
    const m = vide();
    bloc(m, 4, 8, 18, 30);
    bloc(m, 22, 8, 36, 28);
    const { masque } = nettoyer(m);
    expect(at(masque, 10, 15)).toBe(1);
    expect(at(masque, 30, 15)).toBe(1);
  });
  it("rebouche l'étiquette de cuir, pas l'espace entre deux jambes", () => {
    const m = vide();
    bloc(m, 5, 5, 35, 35);
    bloc(m, 10, 10, 13, 13, 0);
    bloc(m, 18, 14, 25, 32, 0);
    const { masque } = nettoyer(m);
    expect(at(masque, 11, 11)).toBe(1);
    expect(at(masque, 21, 20)).toBe(0);
  });
  it("refuse une découpe vide ou qui prend toute la photo", () => {
    expect(credible(nettoyer(vide()).part)).toBe(false);
    const plein = vide();
    plein.v.fill(1);
    expect(credible(nettoyer(plein).part)).toBe(false);
  });
  it("réunit les deux passages en gardant le plus sûr", () => {
    const loin = vide();
    const pres = vide();
    pres.v.fill(1);
    const r = reunir(loin, pres, { x: 0.25, y: 0.25, w: 0.5, h: 0.5 }, W, W);
    expect(at(r, 20, 20)).toBeCloseTo(1);
    expect(at(r, 2, 2)).toBe(0);
    expect(cadreDe(r, 0.5, 0)).toEqual({ x: 0.25, y: 0.25, w: 0.5, h: 0.5 });
  });
  it("bord net : transparent sous le seuil, plein au-dessus", () => {
    expect(opacite(0.3)).toBe(0);
    expect(opacite(0.7)).toBe(1);
    expect(opacite(0.5)).toBeCloseTo(0.5);
  });
  it("se range à côté de la photo d'origine", () => {
    expect(cheminDecoupe("compte/photo/display.webp")).toBe("compte/photo/detour.webp");
  });
});
