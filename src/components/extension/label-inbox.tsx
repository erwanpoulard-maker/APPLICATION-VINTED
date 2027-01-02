"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { askExtension } from "@/lib/extension/bridge";
import { createClient } from "@/lib/supabase/client";
import { designer } from "@/lib/domain/numero";
import { storeLabel } from "@/lib/labels/store";
import { splitLabelsByShop, type ShopRef } from "@/lib/labels/shop-split";
import { findSaleItem, markSoldFromLabel } from "@/app/(app)/articles/bordereau-actions";
import { linkVinted } from "@/app/(app)/boutiques/actions";

type Pending = { id: string; at: number; vintedId: string; title: string; pdf: string; vintedMemberId?: string };
type Link_ = { shopId: string; memberId: string; login: string; shopName?: string };

const toBytes = (b64: string) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)).buffer;

/**
 * Les bordereaux que l'extension a gardés quand vous les avez téléchargés sur Vinted :
 * Vendia retrouve l'article, range le bordereau sur sa fiche et le marque vendu. Rien à déposer.
 * Quand l'article ne se retrouve pas, Vendia le dit : la vente se note alors d'un clic sur l'article.
 * Avec plusieurs boutiques, un bordereau ne va que dans la boutique de son compte Vinted.
 * Enregistre aussi les comptes Vinted que vous avez confirmés sur Vinted pour une boutique.
 */
export function LabelInbox() {
  const [done, setDone] = useState<string[]>([]);
  const [lost, setLost] = useState<{ id: string; titre: string }[]>([]);
  const [waiting, setWaiting] = useState<Record<string, number>>({});
  const [linked, setLinked] = useState<string[]>([]);
  const [off, setOff] = useState(false);
  const running = useRef(false);

  const syncLinks = useCallback(async () => {
    const got = await askExtension<{ type: string; links?: Link_[] }>({ type: "links-get" }, ["links"], 1500);
    const links = got?.links ?? [];
    if (!links.length) return;
    const doneIds: string[] = [];
    const notes: string[] = [];
    for (const l of links) {
      const r = await linkVinted(l.shopId, l.memberId, l.login ?? "");
      doneIds.push(l.shopId);
      notes.push(r.ok ? `compte Vinted « ${l.login || l.memberId} » relié à la boutique « ${l.shopName ?? ""} »` : `compte Vinted « ${l.login || l.memberId} » non relié : ${r.error ?? "réessayez depuis la page Boutiques"}`);
    }
    await askExtension({ type: "links-done", shopIds: doneIds }, ["links-done"], 1500);
    setLinked(notes);
  }, []);

  const run = useCallback(async () => {
    if (running.current) return;
    running.current = true;
    try {
      await syncLinks();
      const got = await askExtension<{ type: string; labels?: Pending[] }>({ type: "labels-get" }, ["labels"], 1500);
      const labels = got?.labels ?? [];
      if (!labels.length) return;
      const supabase = createClient();
      if (!supabase) return;
      const shopsRes = await supabase.rpc("my_shops");
      const shops: ShopRef[] = shopsRes.error ? [] : (shopsRes.data ?? []).map((s) => ({ id: s.id, name: s.name, vintedMemberId: s.vinted_member_id, active: s.active }));
      const { here, elsewhere } = splitLabelsByShop(labels, shops);
      setWaiting(elsewhere);
      const ok: string[] = [];
      const names: string[] = [];
      const missing: { id: string; titre: string }[] = [];
      for (const l of here) {
        const item = await findSaleItem(l.vintedId ?? "", l.title ?? "");
        if (!item) {
          missing.push({ id: l.id, titre: l.title });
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
        names.push(designer({ numero: item.numero, titre: item.title }));
      }
      if (ok.length) await askExtension({ type: "labels-done", ids: ok }, ["labels-done"], 1500);
      setDone((d) => [...d, ...names]);
      setLost(missing);
    } finally {
      running.current = false;
    }
  }, [syncLinks]);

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

  const compris = () => {
    void askExtension({ type: "labels-done", ids: lost.map((l) => l.id) }, ["labels-done"], 1500);
    setLost([]);
  };

  const waitingList = Object.entries(waiting);
  if (!done.length && !lost.length && !off && !waitingList.length && !linked.length) return null;
  return (
    <div className="flex flex-col gap-1.5 bg-pin px-5 py-4 font-semibold text-white">
      {linked.map((n) => (
        <p key={n} className="m-0">
          {n.charAt(0).toUpperCase() + n.slice(1)}.
        </p>
      ))}
      {done.length ? (
        <p className="m-0">
          {done.length > 1 ? `${done.length} bordereaux rangés` : "Bordereau rangé"} et {done.length > 1 ? "articles marqués vendus" : "article marqué vendu"} : {done.join(", ")}.
        </p>
      ) : null}
      {waitingList.map(([name, n]) => (
        <p key={name} className="m-0">
          {n > 1 ? `${n} bordereaux attendent` : "1 bordereau attend"} la boutique « {name} » : ouvrez-la (en haut de l’écran) pour {n > 1 ? "les" : "le"} ranger.
        </p>
      ))}
      {lost.length ? (
        <p className="m-0">
          Vendu sur Vinted, mais Vendia n’a pas retrouvé l’article{lost.some((l) => l.titre) ? ` (${lost.map((l) => l.titre).filter(Boolean).join(", ")})` : ""}. Ouvrez-le et touchez « C’est
          vendu ».{" "}
          <button type="button" className="rv-lien" onClick={compris}>
            J’ai compris
          </button>
        </p>
      ) : null}
      {off ? <p className="m-0">Des bordereaux attendent, mais la base de Vendia n’est pas encore prête à les garder.</p> : null}
    </div>
  );
}
