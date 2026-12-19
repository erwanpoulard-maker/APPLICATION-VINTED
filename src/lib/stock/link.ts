import { temuGoodsId } from "@/lib/sourcing/margin";

/**
 * Lien Temu utilisable pour suivre le stock, à partir de ce que la personne colle :
 *   - une page produit (« https://www.temu.com/fr/…-g-601099512345678.html », depuis Chrome) ;
 *   - un lien de partage de l'application Temu (« https://temu.to/k/… »), souvent collé avec du texte autour.
 * Les paramètres de suivi (publicité, partage) sont retirés.
 */
export function parseTemuLink(raw: string): { url: string; goodsId: string | null; share: boolean } | null {
  const found = String(raw ?? "").match(/https?:\/\/[^\s<>"'«»]+/i);
  if (!found) return null;
  let u: URL;
  try {
    u = new URL(found[0].replace(/^http:/i, "https:"));
  } catch {
    return null;
  }
  const host = u.hostname.toLowerCase();
  if (host === "temu.to" || host.endsWith(".temu.to")) return u.pathname.length > 1 ? { url: `https://temu.to${u.pathname}`.slice(0, 300), goodsId: null, share: true } : null;
  if (host !== "temu.com" && !host.endsWith(".temu.com")) return null;
  const goodsId = temuGoodsId(u.pathname + u.search);
  if (!goodsId) return null;
  const url = /-g-\d{6,20}\.html$/.test(u.pathname) ? `https://www.temu.com${u.pathname}` : `https://www.temu.com/goods.html?goods_id=${goodsId}`;
  return { url: url.slice(0, 500), goodsId, share: false };
}

/** Le lien peut-il être relu par l'extension (page produit ou lien de partage) ? */
export function isStockLink(url: string | null | undefined): boolean {
  return !!url && parseTemuLink(url) != null;
}
