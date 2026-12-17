import manifest from "../../../extension/manifest.json";

/** Version de l'extension livrée avec cette version de Vendia (lue dans extension/manifest.json). */
export const EXTENSION_VERSION: string = manifest.version;

/** -1 si a est plus ancienne que b, 0 si égale, 1 si plus récente. */
export function compareVersions(a: string, b: string): number {
  const pa = a.split(".").map((n) => Number.parseInt(n, 10) || 0);
  const pb = b.split(".").map((n) => Number.parseInt(n, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (d) return d < 0 ? -1 : 1;
  }
  return 0;
}

export type BrowserKind = "chrome" | "edge" | "phone" | "other";

/** Navigateur capable d'installer l'extension ? (Chrome, Edge, Brave… sur ordinateur). */
export function browserKind(userAgent: string, iPadLike = false): BrowserKind {
  if (iPadLike || /Android|iPhone|iPad|iPod|Mobile/i.test(userAgent)) return "phone";
  if (/Edg\//.test(userAgent)) return "edge";
  if (/Firefox\/|FxiOS/.test(userAgent)) return "other";
  if (/Chrome\/|Chromium\//.test(userAgent)) return "chrome";
  return "other";
}

/** Adresse de la page des extensions, selon le navigateur. */
export function extensionsPage(kind: BrowserKind): string {
  return kind === "edge" ? "edge://extensions" : "chrome://extensions";
}
