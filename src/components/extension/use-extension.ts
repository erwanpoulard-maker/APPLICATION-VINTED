"use client";

import { useEffect, useState } from "react";
import { askExtension } from "@/lib/extension/bridge";
import { EXTENSION_VERSION, browserKind, compareVersions, type BrowserKind } from "@/lib/extension/expected";

export type ExtensionState =
  | { kind: "checking" }
  | { kind: "phone" }
  | { kind: "browser"; browser: BrowserKind }
  | { kind: "missing"; browser: BrowserKind }
  | { kind: "outdated"; browser: BrowserKind; version: string; expected: string }
  | { kind: "ok"; browser: BrowserKind; version: string };

async function detect(): Promise<ExtensionState> {
  const iPadLike = navigator.maxTouchPoints > 1 && /Macintosh/.test(navigator.userAgent);
  const browser = browserKind(navigator.userAgent, iPadLike);
  if (browser === "phone") return { kind: "phone" };
  const pong = await askExtension<{ type: string; version?: string }>({ type: "ping" }, ["pong"], 1200);
  const version = pong?.version ?? document.documentElement.dataset.pliExtension ?? null;
  if (!version) return browser === "other" ? { kind: "browser", browser } : { kind: "missing", browser };
  if (compareVersions(version, EXTENSION_VERSION) < 0) return { kind: "outdated", browser, version, expected: EXTENSION_VERSION };
  return { kind: "ok", browser, version };
}

/**
 * L'extension Vendia est-elle là, et à jour ? Revérifie quand on revient sur l'onglet.
 * (Chrome n'ajoute l'extension qu'aux pages chargées APRÈS son installation : il faut recharger Vendia.)
 */
export function useExtension(): ExtensionState {
  const [state, setState] = useState<ExtensionState>({ kind: "checking" });
  useEffect(() => {
    let alive = true;
    const run = () => detect().then((s) => alive && setState(s));
    run();
    const onVisible = () => document.visibilityState === "visible" && run();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      alive = false;
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);
  return state;
}
