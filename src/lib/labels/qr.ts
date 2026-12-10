import qrcode from "qrcode-generator";

/**
 * QR code en un seul tracé SVG (un carré par module), sans marge :
 * à placer dans un <svg viewBox="0 0 size size">.
 */
export function qrPath(text: string): { size: number; d: string } {
  const qr = qrcode(0, "M");
  qr.addData(text);
  qr.make();
  const size = qr.getModuleCount();
  let d = "";
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) if (qr.isDark(r, c)) d += `M${c} ${r}h1v1h-1z`;
  }
  return { size, d };
}
