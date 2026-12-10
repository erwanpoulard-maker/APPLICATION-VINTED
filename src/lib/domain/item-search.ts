/**
 * Recherche d'un article physique : par numéro (« A-0012 », « 12 », « a12 »),
 * par emplacement (« Bac 3 ») ou par mot du titre. Un code scanné depuis une
 * étiquette arrive sous forme d'adresse (…/articles/A-0012) : on en garde le code.
 */
export type ItemSearch = { kind: "none" } | { kind: "number"; number: number; raw: string } | { kind: "text"; text: string };

export function parseItemSearch(input: string | null | undefined): ItemSearch {
  let raw = (input ?? "").trim();
  const fromUrl = raw.match(/\/articles\/([^/?#\s]+)/);
  if (fromUrl) {
    try {
      raw = decodeURIComponent(fromUrl[1]);
    } catch {
      raw = fromUrl[1];
    }
  }
  raw = raw.replace(/\s+/g, " ").trim();
  if (!raw) return { kind: "none" };

  // « 12 », « 0012 », « A-0012 », « A0012 », « a 12 » — mais pas « Bac 3 ».
  const num = raw.match(/^(?:[a-z]{1,3}\s*-\s*|[a-z]\s*)?0*(\d{1,7})$/i);
  if (num) return { kind: "number", number: Number(num[1]), raw };

  // Caractères qui ont un sens dans les filtres de la base : retirés.
  const text = raw.replace(/[,()"\\*%]/g, " ").replace(/\s+/g, " ").trim();
  return text ? { kind: "text", text } : { kind: "none" };
}

/** Emplacement tel que tapé, nettoyé. Vide = pas d'emplacement. */
export function normalizeLocation(raw: string | null | undefined): string | null {
  const v = (raw ?? "").replace(/\s+/g, " ").trim().slice(0, 60);
  return v || null;
}
