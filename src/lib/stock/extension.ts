"use client";

import { useEffect, useRef, useSyncExternalStore } from "react";
import { askExtension } from "@/lib/extension/bridge";
import { compareVersions } from "@/lib/extension/expected";

/** Première version de l'extension qui suit le stock. */
export const STOCK_EXTENSION = "1.11.0";

const noSubscribe = () => () => {};
/** L'extension (assez récente pour le suivi du stock) est-elle dans ce navigateur ? */
export function useStockExtension(): boolean {
  return useSyncExternalStore(
    noSubscribe,
    () => {
      const v = document.documentElement.dataset.pliExtension;
      return !!v && compareVersions(v, STOCK_EXTENSION) >= 0;
    },
    () => false,
  );
}

/** Où en est le suivi du stock dans l'extension (extension/background.js, statusOf). */
export interface ExtensionStockStatus {
  version: string;
  watched: number;
  lastCheckAt: number | null;
  lastRunAt: number | null;
  lastOkAt: number | null;
  pausedUntil: number | null;
  status: string;
  statusDetail: string;
  checksToday: number;
  pending: number;
  unseen: number;
  log: { at: number; title: string; how?: string; result: string; status?: number; then?: string; note?: string }[];
}

export interface ExtensionStockRun {
  checked: number;
  tabs: number;
  total: number;
  status: ExtensionStockStatus;
}

type Reply<T> = { type: string; result?: T | null; error?: string };

/** null : pas d'extension 1.11 sur ce navigateur. */
export async function stockStatus(): Promise<ExtensionStockStatus | null> {
  const r = await askExtension<Reply<ExtensionStockStatus>>({ type: "stock-status" }, ["stock-status"], 2500);
  return r?.result ?? null;
}

/** « Vérifier maintenant » : quelques produits (ou ceux donnés), l'un après l'autre. Peut prendre une minute. */
export async function runStockCheck(ids?: string[]): Promise<ExtensionStockRun | null> {
  const r = await askExtension<Reply<ExtensionStockRun>>({ type: "stock-run", ids: ids ?? [] }, ["stock-run"], 180_000);
  return r?.result ?? null;
}

/** Les alertes ont été vues dans Vendia : l'icône de l'extension s'efface. */
export async function stockSeen(): Promise<void> {
  await askExtension({ type: "stock-seen" }, ["stock-seen"], 1500);
}

/** Un relevé vient d'arriver (extension) : appelle `onChange`, au plus une fois toutes les 3 secondes. */
export function useStockChanged(onChange: () => void) {
  const cb = useRef(onChange);
  useEffect(() => {
    cb.current = onChange;
  });
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null;
    const onMessage = (event: MessageEvent) => {
      if (event.source !== window || event.data?.source !== "pli-extension" || event.data.type !== "stock-changed") return;
      if (timer) return;
      timer = setTimeout(() => {
        timer = null;
        cb.current();
      }, 3000);
    };
    window.addEventListener("message", onMessage);
    return () => {
      window.removeEventListener("message", onMessage);
      if (timer) clearTimeout(timer);
    };
  }, []);
}

const ago = (t: number | null, now: number) => {
  if (!t) return "jamais";
  const min = Math.round((now - t) / 60e3);
  if (min < 1) return "à l’instant";
  if (min < 60) return `il y a ${min} min`;
  const h = Math.round(min / 60);
  return h < 48 ? `il y a ${h} h` : `il y a ${Math.round(h / 24)} jours`;
};
export { ago as agoFrom };
