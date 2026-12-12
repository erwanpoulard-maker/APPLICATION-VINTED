"use client";

import { useEffect, useState } from "react";
import { readVintedDrafts, type VintedDraft } from "@/lib/extension/bridge";
import { whenFr } from "@/lib/text/when";

/** Petit repère « Brouillon Vinted » quand l'extension a enregistré le brouillon de cet article. */
export function DraftBadge({ code, long = false }: { code: string; long?: boolean }) {
  const [draft, setDraft] = useState<VintedDraft | null>(null);
  useEffect(() => {
    let alive = true;
    const load = () => readVintedDrafts([code]).then((d) => alive && setDraft(d[code] ?? null));
    load();
    window.addEventListener("focus", load);
    return () => {
      alive = false;
      window.removeEventListener("focus", load);
    };
  }, [code]);
  if (!draft) return null;
  const when = whenFr(new Date(draft.at));
  return (
    <span
      className="inline-flex items-center rounded-full bg-[#e4f3ea] px-2 py-0.5 text-xs font-[600] whitespace-nowrap text-[#14432f]"
      title={`Brouillon enregistré sur Vinted ${when}${draft.missing.length ? ` · à compléter : ${draft.missing.join(", ")}` : ""}`}
    >
      {long ? `Brouillon sur Vinted ${when}${draft.missing.length ? ` · à compléter : ${draft.missing.join(", ")}` : ""}` : "Brouillon Vinted"}
    </span>
  );
}
