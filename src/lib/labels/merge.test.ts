import { describe, expect, it } from "vitest";
import { PDFDocument } from "pdf-lib";
import { mergeLabels, THERMAL } from "./merge";

async function fakeLabel(w: number, h: number, pages = 1) {
  const d = await PDFDocument.create();
  for (let i = 0; i < pages; i++) d.addPage([w, h]).drawText("CODE 123", { x: 20, y: 20, size: 12 });
  return d.save();
}

describe("bordereaux groupés", () => {
  it("fiche de préparation + toutes les pages, au format d'origine", async () => {
    const files = [
      { name: "a.pdf", bytes: await fakeLabel(595, 842), item: { code: "A-0001", title: "Jean Levi’s 501 👖", size: "W33", bin: "B3" } },
      { name: "b.pdf", bytes: await fakeLabel(595, 842, 2), item: null },
      { name: "c.pdf", bytes: new TextEncoder().encode("pas un pdf") },
    ];
    const r = await mergeLabels(files, { thermal: false, packingSheet: true, dateLabel: "11 décembre" });
    expect(r.errors).toEqual(["c.pdf : fichier PDF illisible, ignoré."]);
    expect(r.pages).toBe(4);
  });
  it("format thermique 10 × 15, page paysage tournée", async () => {
    const r = await mergeLabels([{ name: "a.pdf", bytes: await fakeLabel(842, 595) }], { thermal: true, packingSheet: false, dateLabel: "" });
    const d = await PDFDocument.load(r.pdf);
    expect(d.getPageCount()).toBe(1);
    expect(Math.round(d.getPage(0).getWidth())).toBe(Math.round(THERMAL.width));
  });
});
