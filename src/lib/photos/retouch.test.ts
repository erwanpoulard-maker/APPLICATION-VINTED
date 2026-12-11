import { describe, expect, it } from "vitest";
import { retouchState, analyze, colorGains, defaultSettings, frameFor, isNoop, lightCurve, parseSettings, render, tiltOf, type Pixels } from "./retouch";

/** Image synthétique : fond « bois » orangé, rectangle bleu marine penché de `deg` degrés au centre. */
function scene(w: number, h: number, deg = 0, opts: { garment?: [number, number, number]; bg?: [number, number, number]; cast?: number } = {}): Pixels {
  const data = new Uint8ClampedArray(w * h * 4);
  const t = (deg * Math.PI) / 180;
  const garment = opts.garment ?? [30, 40, 90];
  const bg = opts.bg ?? [150, 95, 45];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const dx = x - w / 2, dy = y - h / 2;
      // Repère du vêtement : on tourne le point de -deg.
      const u = dx * Math.cos(-t) - dy * Math.sin(-t);
      const v = dx * Math.sin(-t) + dy * Math.cos(-t);
      const inside = Math.abs(u) < w * 0.25 && Math.abs(v) < h * 0.22;
      // Veinage léger du bois.
      const grain = inside ? 0 : Math.sin(y * 0.9 + x * 0.05) * 6;
      const c = inside ? garment : bg;
      const o = (y * w + x) * 4;
      data[o] = c[0] + grain;
      data[o + 1] = c[1] + grain;
      data[o + 2] = c[2] + grain + (opts.cast ?? 0);
      data[o + 3] = 255;
    }
  }
  return { width: w, height: h, data };
}

describe("retouche douce", () => {
  it("repère le vêtement posé sur la table et propose de recadrer", () => {
    const a = analyze(scene(300, 400));
    expect(a.garmentFound).toBe(true);
    expect(a.garment!.x).toBeGreaterThan(0.2);
    expect(a.garment!.x + a.garment!.w).toBeLessThan(0.8);
    const s = defaultSettings(a);
    expect(s.crop).toBe(true);
    const f = frameFor(300, 400, a, s);
    // Même format que l'original, vêtement entier dedans.
    expect(f.w / f.h).toBeCloseTo(300 / 400, 2);
    expect(f.w).toBeGreaterThan(300 * 0.5);
    expect(f.w).toBeLessThan(300);
  });

  it("ne recadre pas un gros plan (étiquette, matière)", () => {
    const close = scene(300, 400, 0, { garment: [30, 40, 90] });
    // Le vêtement remplit toute la photo.
    for (let i = 0; i < close.data.length; i += 4) close.data.set([30 + (i % 7), 40, 90], i);
    const a = analyze(close);
    expect(a.garmentFound).toBe(false);
    expect(defaultSettings(a).crop).toBe(false);
    expect(defaultSettings(a).background).toBe(false);
  });

  it("mesure l'inclinaison sur les bords du vêtement, dans le bon sens", () => {
    for (const deg of [3, -2.5]) {
      const a = analyze(scene(320, 420, deg));
      expect(Math.abs(a.angle - deg)).toBeLessThan(0.6);
    }
    expect(analyze(scene(320, 420, 0)).angle).toBe(0);
  });

  it("une photo redressée a ses bords droits", () => {
    const src = scene(320, 420, 4);
    const a = analyze(src);
    const out = render(src, a, { ...defaultSettings(a), crop: false, intensity: 0 });
    const after = analyze(out);
    expect(Math.abs(after.angle)).toBeLessThan(0.6);
    // Aucun coin vide (noir) après rotation.
    for (const o of [0, (out.width - 1) * 4, (out.height - 1) * out.width * 4, out.data.length - 4]) {
      expect(out.data[o] + out.data[o + 1] + out.data[o + 2]).toBeGreaterThan(100);
    }
  });

  it("n'ôte pas la couleur du bois : seule une dominante sur les blancs est corrigée", () => {
    expect(colorGains(scene(200, 260))).toEqual([1, 1, 1]);
    const bluish = scene(200, 260, 0, { garment: [215, 220, 235] });
    const [r, , b] = colorGains(bluish);
    expect(r).toBeGreaterThan(1);
    expect(b).toBeLessThan(1);
    expect(b).toBeGreaterThanOrEqual(0.92);
  });

  it("éclaircit une photo sombre sans brûler les blancs", () => {
    const dark = scene(200, 260, 0, { bg: [90, 60, 30], garment: [60, 60, 70] });
    const lut = lightCurve(dark);
    expect(lut[70]).toBeGreaterThan(70);
    expect(lut[255]).toBe(255);
    expect(lut[0]).toBe(0);
    for (let v = 1; v < 256; v++) expect(lut[v]).toBeGreaterThanOrEqual(lut[v - 1]);
  });

  it("à 0 % et sans recadrage ni redressement, la photo ressort identique", () => {
    const src = scene(120, 160);
    const a = analyze(src);
    const s = { ...defaultSettings(a), intensity: 0, crop: false, straighten: false };
    expect(isNoop(a, s)).toBe(true);
    const out = render(src, a, s);
    expect(out.width).toBe(120);
    let diff = 0;
    for (let i = 0; i < out.data.length; i++) diff = Math.max(diff, Math.abs(out.data[i] - src.data[i]));
    expect(diff).toBeLessThanOrEqual(1);
  });

  it("le fond est adouci mais le vêtement ne bouge pas", () => {
    const src = scene(300, 400);
    const a = analyze(src);
    const s = { ...defaultSettings(a), crop: false, light: false, color: false, intensity: 1 };
    const out = render(src, a, s);
    const at = (p: Pixels, x: number, y: number) => p.data[(y * p.width + x) * 4];
    // Centre du vêtement identique.
    expect(Math.abs(at(out, 150, 200) - at(src, 150, 200))).toBeLessThanOrEqual(1);
    // Veinage du fond atténué.
    const spread = (p: Pixels) => {
      const col = Array.from({ length: 30 }, (_, k) => at(p, 10, 10 + k));
      return Math.max(...col) - Math.min(...col);
    };
    expect(spread(out)).toBeLessThan(spread(src));
  });

  it("relit des réglages enregistrés en les bornant", () => {
    expect(parseSettings(null)).toBeNull();
    const s = parseSettings({ intensity: 4, angle: 30, crop: true, background: "oui" })!;
    expect(s.intensity).toBe(1);
    expect(s.angle).toBe(8);
    expect(s.crop).toBe(true);
    expect(s.background).toBe(false);
  });

  it("distingue photo jamais proposée, refusée et retouchée", () => {
    expect(retouchState(null)).toBe("none");
    expect(retouchState({ declined: true })).toBe("declined");
    expect(parseSettings({ declined: true })).toBeNull();
    expect(retouchState({ intensity: 0.7 })).toBe("done");
  });

  it("garde la tolérance d'angle sur un masque vide", () => {
    expect(tiltOf(new Uint8Array(100), 10, 10)).toBe(0);
  });
});
