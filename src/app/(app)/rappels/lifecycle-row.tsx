"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { formatCents, formatCentsInput, parseEurosToCents } from "@/lib/money";
import { lifecycleAct } from "../publication/actions";

export interface LifecycleRowData {
  itemId: string;
  code: string;
  title: string | null;
  priceCents: number | null;
  listingId: string;
  thumbUrl: string | null;
  age: number;
  day: number;
  action: "baisse" | "republier";
  percent?: number;
  suggestedCents: number | null;
  atFloor: boolean;
}

/** Une étape du cycle de vie : Vendia propose, vous le faites sur Vinted, puis vous cliquez. */
export function LifecycleRow({ r }: { r: LifecycleRowData }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [price, setPrice] = useState(formatCentsInput(r.suggestedCents) ?? "");
  const act = (act: "baisse" | "republier" | "ignorer" | "reporter", priceCents?: number | null) =>
    start(async () => {
      setError(null);
      const res = await lifecycleAct({ itemId: r.itemId, listingId: r.listingId, day: r.day, act, priceCents });
      if (res.error) setError(res.error);
      else router.refresh();
    });

  return (
    <li className="flex flex-wrap items-center gap-3 border-b border-line py-3 last:border-0">
      {r.thumbUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={r.thumbUrl} alt="" className="h-12 w-12 shrink-0 rounded-sm object-cover" />
      ) : (
        <span className="h-12 w-12 shrink-0 rounded-sm bg-sunken" />
      )}
      <div className="flex min-w-[200px] flex-1 flex-col">
        <Link href={`/articles/${r.code}`} className="text-sm font-[550] no-underline">
          {r.title ?? r.code}
        </Link>
        <span className="text-xs text-subtle">
          {r.code} · en vente depuis {r.age} jours · {formatCents(r.priceCents)}
        </span>
        <span className="mt-0.5 text-xs text-muted">
          {r.action === "republier"
            ? "Proposé : republier. Supprimez d’abord l’ancienne annonce sur Vinted (jamais deux fois le même article en ligne), puis remettez-la."
            : r.atFloor
              ? `Proposé : −${r.percent} %, mais le prix est déjà au plancher. Gardez-le, ou republiez-la.`
              : `Proposé : −${r.percent} %. Changez le prix sur Vinted, puis confirmez ici.`}
        </span>
      </div>
      <div className="flex w-full flex-wrap items-center gap-2 md:w-auto">
        {r.action === "baisse" && !r.atFloor ? (
          <form
            className="flex items-center gap-1.5"
            onSubmit={(e) => {
              e.preventDefault();
              act("baisse", parseEurosToCents(price));
            }}
          >
            <input
              value={price}
              onChange={(e) => setPrice(e.target.value)}
              inputMode="decimal"
              aria-label="Nouveau prix en euros"
              className="h-10 w-[84px] rounded-md md:h-8 md:w-[72px] border border-line-strong bg-surface px-2 text-sm tabular-nums outline-none focus:border-pin"
            />
            <Button type="submit" variant="primary" disabled={pending} className="h-10 md:h-8">
              Prix changé sur Vinted ✓
            </Button>
          </form>
        ) : null}
        {r.action === "republier" ? (
          <>
            <Link href={`/articles/${r.code}`} className="inline-flex h-10 items-center text-sm text-pin-ink md:h-auto md:text-xs">
              ouvrir la fiche
            </Link>
            <Button type="button" variant="primary" disabled={pending} className="h-10 md:h-8" onClick={() => act("republier")}>
              Republiée ✓
            </Button>
          </>
        ) : null}
        <Button type="button" disabled={pending} className="h-10 md:h-8" onClick={() => act("reporter")}>
          Dans 3 jours
        </Button>
        <Button type="button" variant="ghost" disabled={pending} className="h-10 md:h-8" onClick={() => act("ignorer")}>
          Ignorer
        </Button>
      </div>
      {error ? <p className="m-0 w-full text-xs text-warn-ink">{error}</p> : null}
    </li>
  );
}
