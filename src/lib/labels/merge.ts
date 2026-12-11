import { PDFDocument, StandardFonts, degrees, rgb, type PDFFont } from "pdf-lib";

/**
 * Bordereaux groupés, entièrement dans le navigateur (aucun fichier envoyé) :
 * une fiche de préparation (article, bac, bordereau) puis tous les
 * bordereaux à la suite, au format d'origine ou réduits en 10 × 15 cm pour
 * une imprimante thermique.
 */

export interface LabelFile {
  name: string;
  bytes: ArrayBuffer | Uint8Array;
  item?: { code: string; title: string | null; size: string | null; bin: string | null } | null;
}

const MM = 72 / 25.4;
export const THERMAL = { width: 100 * MM, height: 150 * MM };

/** Retire les caractères que la police PDF standard ne sait pas écrire (émojis…). */
export function safeText(font: PDFFont, text: string): string {
  let out = "";
  for (const ch of text.replace(/[‐-―]/g, "-")) {
    try {
      font.encodeText(ch);
      out += ch;
    } catch {
      // caractère ignoré
    }
  }
  return out;
}

function fit(font: PDFFont, text: string, size: number, max: number): string {
  let t = safeText(font, text);
  while (t.length > 1 && font.widthOfTextAtSize(t, size) > max) t = t.slice(0, -2) + "…";
  return t;
}

export async function mergeLabels(
  files: LabelFile[],
  opts: { thermal: boolean; packingSheet: boolean; dateLabel: string },
): Promise<{ pdf: Uint8Array; pages: number; errors: string[] }> {
  const out = await PDFDocument.create();
  const font = await out.embedFont(StandardFonts.Helvetica);
  const bold = await out.embedFont(StandardFonts.HelveticaBold);
  const errors: string[] = [];
  const loaded: { file: LabelFile; doc: PDFDocument }[] = [];
  for (const f of files) {
    try {
      loaded.push({ file: f, doc: await PDFDocument.load(f.bytes, { ignoreEncryption: true }) });
    } catch {
      errors.push(`${f.name} : fichier PDF illisible, ignoré.`);
    }
  }

  if (opts.packingSheet && loaded.length) {
    const W = 595.28;
    const H = 841.89;
    let page = out.addPage([W, H]);
    let y = H - 56;
    page.drawText(safeText(bold, `Préparation des colis · ${opts.dateLabel}`), { x: 40, y, size: 16, font: bold });
    y -= 22;
    page.drawText(safeText(font, `${loaded.length} colis, dans l’ordre des bordereaux qui suivent. Cochez une fois le colis fermé.`), {
      x: 40,
      y,
      size: 10,
      font,
      color: rgb(0.35, 0.38, 0.36),
    });
    y -= 28;
    for (const [i, { file }] of loaded.entries()) {
      if (y < 60) {
        page = out.addPage([W, H]);
        y = H - 56;
      }
      const it = file.item;
      page.drawRectangle({ x: 40, y: y - 3, width: 12, height: 12, borderColor: rgb(0.2, 0.2, 0.2), borderWidth: 1 });
      page.drawText(safeText(bold, `${i + 1}. ${it?.code ?? "?"}`), { x: 60, y, size: 11, font: bold });
      page.drawText(fit(font, [it?.title ?? "Article non précisé", it?.size].filter(Boolean).join(" · "), 11, 250), { x: 130, y, size: 11, font });
      page.drawText(fit(bold, `Bac : ${it?.bin ?? "-"}`, 11, 80), { x: 390, y, size: 11, font: bold });
      page.drawText(fit(font, `bordereau ${i + 1}`, 9, 90), { x: 480, y, size: 9, font, color: rgb(0.35, 0.38, 0.36) });
      y -= 26;
    }
  }

  for (const { file, doc } of loaded) {
    const copyAsIs = async () => (await out.copyPages(doc, doc.getPageIndices())).forEach((p) => out.addPage(p));
    if (!opts.thermal) {
      await copyAsIs();
      continue;
    }
    let embedded;
    try {
      embedded = await out.embedPages(doc.getPages());
    } catch {
      errors.push(`${file.name} : impossible de le réduire en 10 × 15, gardé tel quel.`);
      await copyAsIs();
      continue;
    }
    for (const e of embedded) {
      const landscape = e.width > e.height;
      const page = out.addPage([THERMAL.width, THERMAL.height]);
      // Une page paysage est tournée d'un quart de tour pour mieux remplir l'étiquette.
      const w = landscape ? e.height : e.width;
      const h = landscape ? e.width : e.height;
      const scale = Math.min(THERMAL.width / w, THERMAL.height / h);
      const dw = w * scale;
      const dh = h * scale;
      const x = (THERMAL.width - dw) / 2;
      const y = (THERMAL.height - dh) / 2;
      if (landscape) page.drawPage(e, { x: x + dw, y, xScale: scale, yScale: scale, rotate: degrees(90) });
      else page.drawPage(e, { x, y, xScale: scale, yScale: scale });
    }
  }
  return { pdf: await out.save(), pages: out.getPageCount(), errors };
}
