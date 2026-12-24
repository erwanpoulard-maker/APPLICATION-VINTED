"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { askExtension } from "@/lib/extension/bridge";
import { createClient } from "@/lib/supabase/client";
import { closetShop, type ClosetItem } from "@/lib/domain/closet";
import { fileCloset, type ClosetResult } from "@/app/(app)/performance/actions";
import { moveItem } from "@/app/(app)/articles/status-actions";
import { dire } from "@/components/ui/toast";
import { plural } from "@/lib/text/plural";

type Closet = { memberId: string; login: string; at: number; items: ClosetItem[] };
type ToMark = ClosetResult["toMark"][number];

/**
 * Vues et favoris que l'extension a lus quand vous avez ouvert votre dressing Vinted :
 * Vendia les range sur chaque article en vente. Si un article encore « en création » est
 * déjà en ligne sur Vinted, un clic le marque « en vente ». Rien n'est changé sur Vinted.
 */
export function ClosetInbox() {
  const router = useRouter();
  const pathname = usePathname();
  const [toMark, setToMark] = useState<ToMark[]>([]);
  const [waiting, setWaiting] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const running = useRef(false);
  const again = useRef(false);
  const source = useRef<{ memberId: string; at: number } | null>(null);
  const page = useRef(pathname);
  useEffect(() => {
    page.current = pathname;
  }, [pathname]);

  const run = useCallback(async () => {
    if (running.current) {
      again.current = true;
      return;
    }
    running.current = true;
    try {
      const got = await askExtension<{ type: string; closets?: Closet[] }>({ type: "closet-get" }, ["closet"], 1500);
      const closets = (got?.closets ?? []).filter((c) => c.items?.length);
      if (!closets.length) return;
      const supabase = createClient();
      if (!supabase) return;
      const res = await supabase.rpc("my_shops");
      const shops = res.error ? [] : (res.data ?? []).map((s) => ({ name: s.name, vintedMemberId: s.vinted_member_id, active: s.active }));
      let elsewhere = "";
      let failed = "";
      for (const c of closets) {
        const shop = closetShop(c.memberId, shops);
        if (shop !== "ici") {
          if (shop) elsewhere = shop.name;
          continue;
        }
        const r = await fileCloset(c.items);
        if (r.error) {
          failed = r.error;
          continue;
        }
        source.current = { memberId: c.memberId, at: c.at };
        setToMark(r.toMark);
        await askExtension({ type: "closet-done", memberId: c.memberId, at: c.at, keep: r.toMark.map((m) => m.vintedId) }, ["closet-done"], 1500);
        if (r.saved) {
          dire(`Vues et favoris de ${plural(r.saved, "annonce(s)")} mis à jour`);
          if (page.current === "/performance") router.refresh();
        }
      }
      setWaiting(elsewhere);
      setError(failed);
    } finally {
      running.current = false;
      if (again.current) {
        again.current = false;
        setTimeout(() => void run(), 0);
      }
    }
  }, [router]);

  useEffect(() => {
    const t = setTimeout(() => void run(), 1500);
    const onMessage = (e: MessageEvent) => {
      if (e.source === window && e.data?.source === "pli-extension" && e.data.type === "closet-changed") void run();
    };
    const onFocus = () => void run();
    window.addEventListener("message", onMessage);
    window.addEventListener("focus", onFocus);
    return () => {
      clearTimeout(t);
      window.removeEventListener("message", onMessage);
      window.removeEventListener("focus", onFocus);
    };
  }, [run]);

  async function mark() {
    if (busy) return;
    setBusy(true);
    setError("");
    for (const m of toMark) {
      const r = await moveItem(m.itemId, "publie");
      if (r.error) {
        setError(`${m.code} : ${r.error}`);
        break;
      }
    }
    // Les chiffres de ces annonces attendaient dans l'extension : ils se rangent maintenant.
    setToMark([]);
    await run();
    setBusy(false);
    router.refresh();
  }

  async function dismiss() {
    const s = source.current;
    setToMark([]);
    if (s) await askExtension({ type: "closet-done", memberId: s.memberId, at: s.at }, ["closet-done"], 1500);
  }

  if (!toMark.length && !waiting && !error) return null;
  return (
    <div className="flex flex-col gap-3 bg-jaune px-5 py-4 text-ink">
      {toMark.length ? (
        <div className="flex flex-col gap-2">
          <p className="m-0">
            {toMark.length > 1 ? "Ces articles sont déjà en ligne sur Vinted" : "Cet article est déjà en ligne sur Vinted"}, mais pas encore « en vente » dans Vendia :{" "}
            <b>{toMark.slice(0, 5).map((m) => m.title || m.code).join(", ")}</b>
            {toMark.length > 5 ? ` et ${toMark.length - 5} de plus` : ""}.
          </p>
          <div className="flex flex-wrap gap-2">
            <button type="button" disabled={busy} onClick={() => void mark()} className="rv-btn rv-b rv-revers">
              {busy ? "Un instant…" : toMark.length > 1 ? `Marquer les ${toMark.length} en vente` : "Marquer en vente"}
            </button>
            <button type="button" disabled={busy} onClick={() => void dismiss()} className="rv-lien">
              Pas maintenant
            </button>
          </div>
        </div>
      ) : null}
      {waiting ? (
        <p className="m-0">
          Des vues et favoris attendent la boutique « {waiting} » : ouvrez-la (en haut de l’écran) pour les ranger.
        </p>
      ) : null}
      {error ? <p className="m-0 font-bold">{error}</p> : null}
    </div>
  );
}
