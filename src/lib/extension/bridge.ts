"use client";

import { createClient } from "@/lib/supabase/client";

/** Parle à l'extension Vendia (pont « pli-bridge.js ») et attend sa réponse. */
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

/** Les photos sont en WebP dans Vendia : on les convertit en JPEG, le format que tous les sites acceptent. */
export async function toJpegDataUrl(url: string): Promise<string> {
  const blob = await fetch(url).then((r) => {
    if (!r.ok) throw new Error("photo introuvable");
    return r.blob();
  });
  const bitmap = await createImageBitmap(blob);
  const canvas = document.createElement("canvas");
  canvas.width = bitmap.width;
  canvas.height = bitmap.height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("conversion impossible");
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bitmap, 0, 0);
  bitmap.close();
  return canvas.toDataURL("image/jpeg", 0.92);
}


export type ExtensionShop = {
  id: string;
  name: string;
  vintedMemberId: string | null;
  vintedLogin: string | null;
  /** Comptes Vinted reliés aux autres boutiques. */
  others: { name: string; vintedMemberId: string }[];
  /** Nombre de boutiques. */
  total: number;
};

/**
 * Boutique ouverte dans Vendia, jointe à chaque annonce envoyée à l'extension :
 * sur Vinted, l'extension vérifie que le compte ouvert est bien celui de cette boutique
 * (et vous demande de le confirmer la première fois). null si la base n'a pas encore les boutiques.
 */
export async function shopForExtension(): Promise<ExtensionShop | null> {
  const supabase = createClient();
  if (!supabase) return null;
  const { data, error } = await supabase.rpc("my_shops");
  if (error || !data?.length) return null;
  const s = data.find((x) => x.active) ?? data[0];
  const others = data.filter((x) => x.id !== s.id && x.vinted_member_id).map((x) => ({ name: x.name, vintedMemberId: x.vinted_member_id as string }));
  return { id: s.id, name: s.name, vintedMemberId: s.vinted_member_id, vintedLogin: s.vinted_login, others, total: data.length };
}
