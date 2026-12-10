import { describe, expect, it } from "vitest";
import { A4, LABEL_FORMATS, labelBox, layoutSheets, perSheet } from "./formats";

describe("planches d'étiquettes", () => {
  it("chaque format tient dans une feuille A4", () => {
    for (const f of LABEL_FORMATS) {
      const last = labelBox(f, perSheet(f) - 1);
      expect(last.x + last.w).toBeLessThanOrEqual(A4.width + 0.01);
      expect(last.y + last.h).toBeLessThanOrEqual(A4.height + 0.01);
    }
  });

  it("reprend une planche entamée puis passe à la suivante", () => {
    const f = LABEL_FORMATS[0]; // 24 par planche
    const sheets = layoutSheets(f, Array.from({ length: 5 }, (_, i) => i), 22);
    expect(sheets).toHaveLength(2);
    expect(sheets[0].map((s) => s.index)).toEqual([22, 23]);
    expect(sheets[1].map((s) => s.index)).toEqual([0, 1, 2]);
  });

  it("remplit ligne par ligne", () => {
    const f = LABEL_FORMATS[0];
    expect(labelBox(f, 1)).toMatchObject({ x: 70, y: 0.5 });
    expect(labelBox(f, 3)).toMatchObject({ x: 0, y: 37.5 });
  });
});
