"use client";

import { plural } from "@/lib/text/plural";
import { useState } from "react";
import { cn } from "@/components/ui/cn";
import { parseEurosToCents } from "@/lib/money";
import { bundleQuote } from "@/lib/domain/negotiation";
import { formatEuroShort, type PriceLevels } from "@/lib/domain/pricing";
import type { BundleDiscount } from "@/lib/domain/replies";
import { CopyBlock } from "../articles/[code]/copy-block";

const ACTION = { accepter: "Accepter", contre_offre: "Contre-offrir", refuser: "Refuser" } as const;

/** Composer un lot (numéros des articles), voir le prix après remise Vinted et que répondre à l'offre. */
export function BundleCalculator({ items, discounts }: { items: { code: string; title: string | null; levels: PriceLevels }[]; discounts: BundleDiscount[] }) {
  const [codes, setCodes] = useState<string[]>([]);
  const [search, setSearch] = useState("");
  const [rawOffer, setRawOffer] = useState("");
  const chosen = codes.map((c) => items.find((i) => i.code === c)!).filter(Boolean);
  const offer = rawOffer.trim() ? parseEurosToCents(rawOffer) : null;
  const q = bundleQuote(chosen.map((i) => ({ code: i.code, levels: i.levels })), discounts, offer);
  const s = search.trim().toLowerCase();
  const matches = s ? items.filter((i) => !codes.includes(i.code) && (i.code.toLowerCase().includes(s) || (i.title ?? "").toLowerCase().includes(s))).slice(0, 6) : [];

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && matches[0]) {
              e.preventDefault();
              setCodes([...codes, matches[0].code]);
              setSearch("");
            }
          }}
          placeholder="Numéro ou titre (Entrée pour ajouter)"
          aria-label="Ajouter un article au lot"
          className="h-[38px] w-72 rounded-md border border-line-strong bg-surface px-3 text-sm outline-none focus:border-pin"
        />
        {chosen.map((i) => (
          <button key={i.code} type="button" onClick={() => setCodes(codes.filter((c) => c !== i.code))} className="rounded-full border border-line-strong bg-sunken px-2.5 py-1 text-xs" title="Retirer du lot">
            {i.code} · {formatEuroShort(i.levels.listed)} ✕
          </button>
        ))}
      </div>
      {matches.length ? (
        <ul className="m-0 flex list-none flex-col rounded-md border border-line p-0 text-sm">
          {matches.map((m) => (
            <li key={m.code}>
              <button
                type="button"
                className="w-full px-3 py-1.5 text-left hover:bg-sunken"
                onClick={() => {
                  setCodes([...codes, m.code]);
                  setSearch("");
                }}
              >
                <span className="font-mono text-xs text-subtle">{m.code}</span> {m.title} · {formatEuroShort(m.levels.listed)}
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      {items.length === 0 ? <p className="m-0 text-xs text-subtle">Aucun article en vente pour l’instant : le calcul de lot marchera dès que des articles seront « En vente ».</p> : null}

      {chosen.length >= 1 ? (
        <div className="grid gap-3 md:grid-cols-2">
          <dl className="m-0 grid grid-cols-[1fr_auto] gap-x-4 gap-y-1 rounded-md border border-line bg-sunken p-3 text-sm">
            <dt className="text-subtle">{plural(q.count, "article(s)")}, prix affichés</dt>
            <dd className="m-0 tabular-nums">{formatEuroShort(q.subtotal)}</dd>
            <dt className="text-subtle">Remise lot Vinted</dt>
            <dd className="m-0 tabular-nums">{q.vintedPercent ? `−${q.vintedPercent} %` : "aucune"}</dd>
            <dt className="font-[550]">Prix du lot vu par l’acheteur</dt>
            <dd className="m-0 font-[650] tabular-nums">{formatEuroShort(q.afterVinted)}</dd>
            <dt className="text-subtle">Somme de vos planchers</dt>
            <dd className="m-0 tabular-nums">{formatEuroShort(q.floorSum)}</dd>
            <dt className="text-subtle">Marge de négociation restante</dt>
            <dd className="m-0 tabular-nums">{formatEuroShort(q.room)}</dd>
          </dl>
          <div className="flex flex-col gap-2">
            <label className="flex flex-col gap-1.5 text-[13px] font-[550]">
              Offre reçue pour le lot ?
              <input
                value={rawOffer}
                onChange={(e) => setRawOffer(e.target.value)}
                inputMode="decimal"
                placeholder="ex. 40"
                className="h-[38px] rounded-md border border-line-strong bg-surface px-3 text-sm outline-none focus:border-pin"
              />
            </label>
            {q.advice ? (
              <>
                <span className={cn("self-start rounded-sm border px-2 py-0.5 text-sm font-[650]", q.advice.action === "accepter" ? "tone-green" : q.advice.action === "refuser" ? "tone-orange" : "tone-blue")}>
                  {ACTION[q.advice.action]}
                  {q.advice.counter != null ? ` à ${formatEuroShort(q.advice.counter)}` : ""}
                </span>
                <p className="m-0 text-sm text-muted">{q.advice.reason}</p>
                <CopyBlock label="Réponse à copier" text={q.advice.message} multiline />
              </>
            ) : null}
          </div>
        </div>
      ) : items.length ? (
        <p className="m-0 text-xs text-subtle">Ajoutez les articles que l’acheteur a mis dans son lot.</p>
      ) : null}
    </div>
  );
}
