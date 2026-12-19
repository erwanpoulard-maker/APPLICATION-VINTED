"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { askExtension } from "@/lib/extension/bridge";
import { createClient } from "@/lib/supabase/client";
import { createShopForVinted, linkVinted, switchShop } from "@/app/(app)/boutiques/actions";
import { planSeenAccounts, type SeenAccount } from "@/lib/shops/seen";

type Shop = { id: string; name: string; vintedMemberId: string | null };
type Question = { account: SeenAccount; free: Shop[] };
type Created = { id: string; name: string; login: string };

/**
 * Un compte Vinted vu par l'extension et relié à aucune boutique :
 * - toutes les boutiques ont déjà leur compte → la boutique suivante se crée toute seule ;
 * - une boutique attend encore son compte → un clic pour dire laquelle (ou une nouvelle),
 *   pour ne jamais remplir le mauvais compte.
 */
export function VintedAccountWatch() {
  const router = useRouter();
  const [created, setCreated] = useState<Created[]>([]);
  const [question, setQuestion] = useState<Question | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const running = useRef(false);
  const dismissed = useRef<Set<string>>(new Set());

  const done = (memberIds: string[]) => askExtension({ type: "seen-done", memberIds }, ["seen-done"], 1500);

  const run = useCallback(async () => {
    if (running.current) return;
    running.current = true;
    try {
      const got = await askExtension<{ type: string; accounts?: SeenAccount[] }>({ type: "seen-get" }, ["seen"], 1500);
      const accounts = got?.accounts ?? [];
      if (!accounts.length) return;
      const supabase = createClient();
      if (!supabase) return;
      const res = await supabase.rpc("my_shops");
      if (res.error) return; // base sans boutiques : rien à faire
      const shops: Shop[] = (res.data ?? []).map((s) => ({ id: s.id, name: s.name, vintedMemberId: s.vinted_member_id }));
      const plan = planSeenAccounts(accounts.filter((a) => !dismissed.current.has(a.memberId)), shops);
      if (plan.known.length) await done(plan.known);
      const made: Created[] = [];
      const handled: string[] = [];
      for (const a of plan.create) {
        const r = await createShopForVinted(a.memberId, a.login);
        if (r.id && r.name) {
          handled.push(a.memberId);
          if (r.created) made.push({ id: r.id, name: r.name, login: a.login || `n° ${a.memberId}` });
        } else if (r.error) setError(r.error);
      }
      if (handled.length) await done(handled);
      if (made.length) {
        setCreated((c) => [...c, ...made]);
        router.refresh();
      }
      setQuestion(plan.ask ? { account: plan.ask, free: plan.free } : null);
    } finally {
      running.current = false;
    }
  }, [router]);

  useEffect(() => {
    const t = setTimeout(() => void run(), 900);
    const onMessage = (e: MessageEvent) => {
      if (e.source === window && e.data?.source === "pli-extension" && e.data.type === "seen-changed") void run();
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

  async function answer(shopId: string | null) {
    if (!question || busy) return;
    setBusy(true);
    setError("");
    const a = question.account;
    if (shopId) {
      const r = await linkVinted(shopId, a.memberId, a.login);
      if (!r.ok) setError(r.error ?? "Compte non relié, réessayez.");
    } else {
      const r = await createShopForVinted(a.memberId, a.login);
      if (r.id && r.name) setCreated((c) => [...c, { id: r.id!, name: r.name!, login: a.login || `n° ${a.memberId}` }]);
      else setError(r.error ?? "Boutique non créée, réessayez.");
    }
    await done([a.memberId]);
    setQuestion(null);
    setBusy(false);
    router.refresh();
    void run();
  }

  // « Plus tard » : on ne redemande pas avant la prochaine ouverture de Vendia.
  function later() {
    if (!question) return;
    dismissed.current.add(question.account.memberId);
    setQuestion(null);
  }

  if (!created.length && !question && !error) return null;
  return (
    <div className="flex flex-col gap-2 rounded-lg border border-pin bg-pin/10 px-4 py-3 text-sm">
      {created.map((c) => (
        <div key={c.id} className="flex flex-wrap items-center gap-2">
          <span className="min-w-0 flex-1">
            🛍️ Nouveau compte Vinted « <b>{c.login}</b> » : <b>{c.name}</b> a été créée pour lui. Ses articles y seront rangés, et l’argent s’ajoute à votre bénéfice.
          </span>
          <form action={switchShop}>
            <input type="hidden" name="shop" value={c.id} />
            <button type="submit" className="cursor-pointer rounded-full border border-pin bg-white px-3 py-1.5 text-[13px] font-[600] text-ink hover:bg-sunken">
              Ouvrir {c.name}
            </button>
          </form>
        </div>
      ))}
      {question ? (
        <div className="flex flex-col gap-2">
          <p className="m-0">
            Sur Vinted, vous êtes connecté au compte « <b>{question.account.login || `n° ${question.account.memberId}`}</b> ». À quelle boutique est-il ?
          </p>
          <div className="flex flex-wrap gap-2">
            {question.free.map((s) => (
              <button key={s.id} type="button" disabled={busy} onClick={() => void answer(s.id)} className="cursor-pointer rounded-full border border-pin bg-pin px-3 py-1.5 text-[13px] font-[600] text-white hover:bg-pin-hover disabled:opacity-60">
                C’est {s.name}
              </button>
            ))}
            <button type="button" disabled={busy} onClick={() => void answer(null)} className="cursor-pointer rounded-full border border-pin bg-white px-3 py-1.5 text-[13px] font-[600] text-ink hover:bg-sunken disabled:opacity-60">
              Nouvelle boutique
            </button>
            <button type="button" disabled={busy} onClick={later} className="cursor-pointer border-0 bg-transparent px-1 text-xs text-subtle underline">
              plus tard
            </button>
          </div>
        </div>
      ) : null}
      {error ? <p className="m-0 text-warn-ink">{error}</p> : null}
    </div>
  );
}
