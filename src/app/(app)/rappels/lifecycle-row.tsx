"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { formatCents, formatCentsInput, parseEurosToCents } from "@/lib/money";
import { Vignette } from "@/components/revers/vignette";
import type { Vue } from "@/lib/revers/vues";
import { lifecycleAct } from "../publication/actions";

export interface LifecycleRowData {
  itemId: string;
  code: string;
  numero: string | null;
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
export function LifecycleRow({ r, vue }: { r: LifecycleRowData; vue?: Vue }) {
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
    <li className="flex flex-wrap items-center gap-3 border-b border-line py-4">
      <Vignette vue={vue} secours={r.thumbUrl} />
      <div className="flex min-w-[200px] flex-1 flex-col">
        <Link href={`/articles/${r.code}`} className="font-bold no-underline hover:underline">
          {r.title ?? "Sans titre"}
        </Link>
        <span className="text-xs text-subtle">
          {r.numero ? `N° ${r.numero} · ` : ""}en vente depuis {r.age} jours · {formatCents(r.priceCents)}
        </span>
        <span className="mt-1 max-w-[42em] text-sm">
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
              className="w-[84px] md:w-[72px] tabular-nums"
            />
            <Button type="submit" disabled={pending}>
              Prix changé sur Vinted
            </Button>
          </form>
        ) : null}
        {r.action === "republier" ? (
          <>
            <Link href={`/articles/${r.code}`} className="rv-lien">
              Ouvrir la fiche
            </Link>
            <Button type="button" disabled={pending} onClick={() => act("republier")}>
              Republiée
            </Button>
          </>
        ) : null}
        <Button type="button" variant="ghost" disabled={pending} onClick={() => act("reporter")}>
          Dans 3 jours
        </Button>
        <Button type="button" variant="ghost" disabled={pending} onClick={() => act("ignorer")}>
          Ignorer
        </Button>
      </div>
      {error ? <p className="m-0 w-full text-xs text-warn-ink">{error}</p> : null}
    </li>
  );
}
