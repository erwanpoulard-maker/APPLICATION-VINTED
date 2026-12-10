import { describe, expect, it } from "vitest";
import { qrPath } from "./qr";

describe("qrPath", () => {
  it("produit un QR carré pour l'adresse d'un article", () => {
    const { size, d } = qrPath("https://application-vinted.vercel.app/articles/A-0012");
    expect(size).toBeGreaterThanOrEqual(21);
    expect(size).toBeLessThanOrEqual(41);
    expect(d.startsWith("M0 0h1v1h-1z")).toBe(true); // coin du motif de repérage
  });
});
