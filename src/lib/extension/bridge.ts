"use client";

/** Parle à l'extension Pli (pont « pli-bridge.js ») et attend sa réponse. */
export function askExtension<T extends { type: string }>(message: object, expect: string[], timeoutMs: number): Promise<T | null> {
  const requestId = Math.random().toString(36).slice(2);
  return new Promise((resolve) => {
    const onMessage = (event: MessageEvent) => {
      if (event.source !== window || event.data?.source !== "pli-extension" || !expect.includes(event.data.type)) return;
      if (event.data.requestId !== undefined && event.data.requestId !== requestId) return;
      cleanup();
      resolve(event.data as T);
    };
    const timer = setTimeout(() => {
      cleanup();
      resolve(null);
    }, timeoutMs);
    const cleanup = () => {
      clearTimeout(timer);
      window.removeEventListener("message", onMessage);
    };
    window.addEventListener("message", onMessage);
    window.postMessage({ source: "pli-app", requestId, ...message }, window.location.origin);
  });
}

export type VintedDraft = { at: number; missing: string[] };

/** Brouillons enregistrés sur Vinted par l'extension, par code d'article (sur ce PC). */
export async function readVintedDrafts(codes: string[]): Promise<Record<string, VintedDraft>> {
  const r = await askExtension<{ type: string; drafts?: Record<string, VintedDraft> }>({ type: "drafts", codes }, ["drafts"], 1200);
  return r?.drafts ?? {};
}
