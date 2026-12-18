"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { askExtension } from "@/lib/extension/bridge";
import { createClient } from "@/lib/supabase/client";
import { storeLabel } from "@/lib/labels/store";
import { findSaleItem, markSoldFromLabel } from "@/app/(app)/bordereaux/actions";

type Pending = { id: string; at: number; vintedId: string; title: string; pdf: string };

const toBytes = (b64: string) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)).buffer;

/**
 * Les bordereaux que l'extension a gardés quand vous les avez téléchargés sur Vinted :
 * Vendia retrouve l'article, range le bordereau sur sa fiche et le marque vendu. Rien à déposer.
 * Ce qui ne trouve pas son article reste ici, avec un lien vers la page Bordereaux.
 */
export function LabelInbox() {
  const [done, setDone] = useState<string[]>([]);
  const [lost, setLost] = useState<string[]>([]);
  const [off, setOff] = useState(false);
  const running = useRef(false);

  const run = useCallback(async () => {
    if (running.current) return;
    running.current = true;
    try {
      const got = await askExtension<{ type: string; labels?: Pending[] }>({ type: "labels-get" }, ["labels"], 1500);
      const labels = got?.labels ?? [];
      if (!labels.length) return;
      const supabase = createClient();
      if (!supabase) return;
      const ok: string[] = [];
      const names: string[] = [];
      const missing: string[] = [];
      for (const l of labels) {
        const item = await findSaleItem(l.vintedId ?? "", l.title ?? "");
        if (!item) {
          missing.push(l.title || "une vente");
          continue;
        }
        const r = await storeLabel(supabase, item.id, toBytes(l.pdf));
        if (r === "pas-active") {
          setOff(true);
          break;
        }
        if (r !== "ok") continue;
        await markSoldFromLabel(item.id);
        ok.push(l.id);
        names.push(item.code);
      }
      if (ok.length) await askExtension({ type: "labels-done", ids: ok }, ["labels-done"], 1500);
      setDone((d) => [...d, ...names]);
      setLost(missing);
    } finally {
      running.current = false;
    }
  }, []);

  useEffect(() => {
    const t = setTimeout(() => void run(), 1200);
    const onMessage = (e: MessageEvent) => {
      if (e.source === window && e.data?.source === "pli-extension" && e.data.type === "labels-changed") void run();
    };
    window.addEventListener("message", onMessage);
    return () => {
      clearTimeout(t);
      window.removeEventListener("message", onMessage);
    };
  }, [run]);

  if (!done.length && !lost.length && !off) return null;
  return (
    <div className="flex flex-col gap-1 rounded-lg border border-line bg-sunken px-4 py-3 text-sm">
      {done.length ? (
        <p className="m-0">
          📄 {done.length > 1 ? `${done.length} bordereaux rangés` : "Bordereau rangé"} et {done.length > 1 ? "articles marqués vendus" : "article marqué vendu"} : {done.join(", ")}.
        </p>
      ) : null}
      {lost.length ? (
        <p className="m-0 text-warn-ink">
          Bordereau reçu de Vinted sans article retrouvé dans Vendia ({lost.join(", ")}). Il reste gardé : <Link href="/bordereaux">choisissez l’article</Link>.
        </p>
      ) : null}
      {off ? <p className="m-0 text-warn-ink">Des bordereaux attendent, mais la base de Vendia n’est pas encore prête à les garder.</p> : null}
    </div>
  );
}
