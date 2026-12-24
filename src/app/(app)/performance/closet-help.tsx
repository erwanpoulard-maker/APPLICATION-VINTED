"use client";

import { useEffect, useState } from "react";
import { askExtension } from "@/lib/extension/bridge";
import { useExtension } from "@/components/extension/use-extension";

/** Le chemin le plus court : un clic ouvre son dressing Vinted, et les chiffres reviennent ici tout seuls. */
export function ClosetHelp({ memberId }: { memberId: string | null }) {
  const extension = useExtension();
  const [seen, setSeen] = useState<string | null>(null);
  const ready = extension.kind === "ok";

  // Boutique pas encore reliée : l'extension connaît le compte ouvert sur Vinted.
  useEffect(() => {
    if (memberId || !ready) return;
    let alive = true;
    void askExtension<{ type: string; accounts?: { memberId: string }[] }>({ type: "seen-get" }, ["seen"], 1500).then((r) => {
      if (alive && r?.accounts?.length === 1) setSeen(r.accounts[0].memberId);
    });
    return () => {
      alive = false;
    };
  }, [memberId, ready]);

  if (!ready) return null;
  const id = memberId ?? seen;
  return id ? (
    <a href={`https://www.vinted.fr/member/${id}`} target="_blank" rel="noreferrer" className="rv-btn rv-noir rv-revers">
      Lire mes chiffres sur Vinted
    </a>
  ) : null;
}
