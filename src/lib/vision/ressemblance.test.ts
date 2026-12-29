import { describe, expect, it } from "vitest";
import type { GarmentInfo } from "./types";
import { ressemblance, seContredisent } from "./ressemblance";

const v = (type: string, color: string | null, distinctive: string | null = null, plus: Partial<GarmentInfo> = {}): GarmentInfo => ({
  type, color, distinctive, audience: null, brand: null, size: null, material: null, defects: [], ...plus,
});

describe("ressemblance entre deux descriptions", () => {
  it("les torsades comptent plus que la nuance : le cardigan plié « marine », puis déplié « bleu »", () => {
    const plie = v("cardigan", "Marine", "torsades, col montant, quatre gros boutons", { brand: "Tommy Hilfiger", size: "S/P" });
    const deplie = v("cardigan court", "Bleu", "coupe courte, six boutons, torsades");
    const autre = v("pull col V", "Noir", "col V à revers, maille côtelée");
    expect(ressemblance(plie, deplie)).toBeGreaterThanOrEqual(5);
    expect(ressemblance(deplie, autre)).toBeLessThan(0);
  });

  it("un gilet et un cardigan sont le même genre de vêtement, un gilet et un jean non", () => {
    expect(ressemblance(v("gilet à capuche", "Crème"), v("cardigan", "Beige"))).toBeGreaterThan(0);
    expect(ressemblance(v("gilet", "Bleu"), v("jean", "Bleu"))).toBeLessThanOrEqual(0);
  });

  it("une veste en jean est une veste, un short de bain un maillot", () => {
    expect(ressemblance(v("veste en jean", null), v("jean", null))).toBeLessThan(0);
    expect(ressemblance(v("short de bain", null), v("maillot de bain", null))).toBeGreaterThan(0);
  });

  it("une couleur franchement différente éloigne, sauf sur un gros plan où elle est devinée", () => {
    const [rouge, vert] = [v("t-shirt", "Rouge"), v("t-shirt", "Vert")];
    expect(ressemblance(rouge, vert)).toBe(0);
    expect(ressemblance(rouge, vert, true)).toBe(2);
    expect(ressemblance(v("t-shirt", "Bleu clair"), v("t-shirt", "Bleu"))).toBe(3);
  });

  it("un col côtelé ne fait pas une maille côtelée", () => {
    const torsade = v("pull", "Gris", "maille torsadée");
    expect(ressemblance(torsade, v("pull", "Gris", "col rond côtelé"))).toBe(4);
    expect(ressemblance(torsade, v("pull", "Gris", "maille côtelée"))).toBe(2);
  });

  it("rayures contre carreaux : deux vêtements", () => {
    expect(ressemblance(v("chemise", "Bleu", "fines rayures"), v("chemise", "Bleu", "carreaux vichy"))).toBe(2);
    expect(ressemblance(v("chemise", "Bleu", "fines rayures"), v("chemise", "Bleu", "rayée, col boutonné"))).toBe(6);
  });
});

describe("étiquettes qui se contredisent", () => {
  const marque = (a: string | null, b: string | null) => seContredisent(v("pull", null, null, { brand: a }), v("pull", null, null, { brand: b }));
  const taille = (a: string | null, b: string | null) => seContredisent(v("pull", null, null, { size: a }), v("pull", null, null, { size: b }));

  it("marques", () => {
    expect(marque("Levi's", "Zara")).toBe(true);
    expect(marque("Levi's", "Denizen from Levi's")).toBe(false);
    expect(marque("Tommy Hilfiger", "Tommy Jeans")).toBe(false);
    expect(marque("Charlott'", "Charlotte")).toBe(false);
    expect(marque("Nike", null)).toBe(false);
  });

  it("tailles, écrites comme sur l'étiquette", () => {
    expect(taille("M", "L")).toBe(true);
    expect(taille("S/P", "S")).toBe(false);
    expect(taille("XL/XG", "XL")).toBe(false);
    expect(taille("W31 L32", "31")).toBe(false);
    expect(taille("W31 L32", "W34 L32")).toBe(true);
    expect(taille("USA 31 / EUR 40 / MEX 31", "W31")).toBe(false);
    expect(taille("38", "M")).toBe(false);
    expect(taille("Taille L", null)).toBe(false);
  });
});
