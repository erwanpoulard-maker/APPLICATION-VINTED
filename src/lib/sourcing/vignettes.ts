import "server-only";
import { photoTemu } from "./vetements";

/**
 * Les photos Temu, en petit, pour que l'IA trie les vêtements. Lues sur les seules adresses d'images de Temu ;
 * une photo qui ne vient pas (trop longue, trop lourde, mauvais format) est laissée de côté.
 */

const TIMEOUT_MS = 7000;
const MAX_BYTES = 1_500_000;
const TYPES = ["image/webp", "image/jpeg", "image/png"] as const;

export async function lireVignette(raw: string | null, largeur = 320): Promise<{ type: (typeof TYPES)[number]; base64: string } | null> {
  const url = photoTemu(raw, largeur);
  if (!url) return null;
  try {
    const res = await fetch(url, { redirect: "error", cache: "no-store", signal: AbortSignal.timeout(TIMEOUT_MS), headers: { accept: TYPES.join(",") } });
    const type = TYPES.find((t) => (res.headers.get("content-type") ?? "").toLowerCase().startsWith(t));
    if (!res.ok || !type || Number(res.headers.get("content-length") ?? 0) > MAX_BYTES) return null;
    const data = await res.arrayBuffer();
    return data.byteLength && data.byteLength <= MAX_BYTES ? { type, base64: Buffer.from(data).toString("base64") } : null;
  } catch {
    return null;
  }
}
