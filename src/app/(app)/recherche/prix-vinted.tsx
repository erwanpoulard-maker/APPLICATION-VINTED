"use client";

import { useEffect, type ReactNode } from "react";
import { askExtension } from "@/lib/extension/bridge";
import { vintedSearchUrl } from "@/lib/sourcing/margin";
import { saveVintedSnapshots } from "./actions";

/** Ouvre une recherche Vinted. L'extension note les prix de cette page-là, celle que vous regardez, et d'aucune autre. */
export function VoirPrix({ mots, children }: { mots: string; children: ReactNode }) {
  return (
    <a href={vintedSearchUrl(mots)} target="_blank" rel="noreferrer" onClick={() => void askExtension({ type: "prices-want", query: mots }, ["prices-want"], 1500)}>
      {children}
    </a>
  );
}

/** De retour de Vinted : les prix notés par l'extension sont rangés sur les objets de cette recherche. */
export function RelevePrix() {
  useEffect(() => {
    const lire = async () => {
      if (document.visibilityState !== "visible") return;
      const r = await askExtension<{ type: string; snapshots?: unknown[] }>({ type: "prices-get" }, ["prices"], 1500);
      if (!r?.snapshots?.length) return;
      if (!(await saveVintedSnapshots(r.snapshots)).error) await askExtension({ type: "prices-done" }, ["prices-done"], 1500);
    };
    void lire();
    document.addEventListener("visibilitychange", lire);
    return () => document.removeEventListener("visibilitychange", lire);
  }, []);
  return null;
}
