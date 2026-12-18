"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Card } from "@/components/ui/card";
import { cn } from "@/components/ui/cn";
import { formatCents, formatCentsInput } from "@/lib/money";
import { temuSearchUrl, vintedSearchUrl, typicalPrice, type MarginResult } from "@/lib/sourcing/margin";
import { deleteSourcing, saveBoughtPrice, setSourcingStatus } from "./actions";

export interface ProductRow {
  id: string;
  source: string;
  title: string;
  category: string | null;
  search_query: string | null;
  temu_url: string | null;
  image_url: string | null;
  temu_price_cents: number | null;
  temu_sales: string | null;
  resale_low_cents: number | null;
  resale_high_cents: number | null;
  demand: number | null;
  sell_speed: string | null;
  risk_level: string;
  risk_note: string | null;
  reasoning: string | null;
  vinted_prices_cents: number[];
  analyzed_at: string | null;
  status: string;
  bought_price_cents: number | null;
  margin: MarginResult;
}

const VERDICT = {
  acheter: { label: "À acheter", cls: "bg-[#e3f4e8] text-[#1d6b37]" },
  tester: { label: "À tester", cls: "bg-[#fff3d6] text-[#7a5300]" },
  eviter: { label: "À éviter", cls: "bg-[#fdeceb] text-[#a1281b]" },
} as const;

const SOURCE: Record<string, string> = { tendances: "Tendances", capture: "Capture", temu: "Page Temu", saisie: "Saisie" };

export function ProductCard({ row }: { row: ProductRow }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [price, setPrice] = useState(formatCentsInput(row.bought_price_cents) ?? "");
  const m = row.margin;
  const verdict = row.analyzed_at ? VERDICT[m.verdict] : null;
  const query = row.search_query || row.title;
  const vintedTypical = typicalPrice(row.vinted_prices_cents);

  const run = (fn: () => Promise<{ error?: string }>) =>
    start(async () => {
      setError(null);
      const r = await fn();
      if (r.error) setError(r.error);
    });

  const reanalyze = () =>
    start(async () => {
      setError(null);
      const res = await fetch("/api/recherche/analyser", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ids: [row.id] }) });
      const json = (await res.json().catch(() => null)) as { error?: string } | null;
      if (!res.ok || json?.error) setError(json?.error ?? "L’analyse n’a pas abouti.");
      router.refresh();
    });

  return (
    <Card className={cn("gap-3", row.status === "ecarte" && "opacity-60", pending && "opacity-70")}>
      <div className="flex gap-3">
        {row.image_url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={row.image_url} alt="" referrerPolicy="no-referrer" className="size-20 shrink-0 rounded-md bg-sunken object-cover" />
        ) : null}
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <div className="flex flex-wrap items-center gap-1.5">
            {verdict ? <span className={cn("rounded-full px-2 py-0.5 text-xs font-semibold", verdict.cls)}>{verdict.label}</span> : <span className="rounded-full bg-sunken px-2 py-0.5 text-xs">En attente d’analyse</span>}
            {row.analyzed_at ? <span className="text-xs tabular-nums text-subtle">note {m.score}/100</span> : null}
            {row.status === "garde" ? <span className="rounded-full bg-sunken px-2 py-0.5 text-xs">Gardé</span> : null}
            {row.status === "achete" ? <span className="rounded-full bg-pin px-2 py-0.5 text-xs text-white">Acheté</span> : null}
            <span className="text-xs text-subtle">{[SOURCE[row.source], row.category].filter(Boolean).join(" · ")}</span>
          </div>
          <h3 className="m-0 text-[15px] leading-snug font-semibold">{row.title}</h3>
          {row.risk_level !== "ok" ? (
            <p className={cn("m-0 text-xs", row.risk_level === "interdit" ? "text-[#a1281b]" : "text-[#7a5300]")}>
              {row.risk_level === "interdit" ? "⛔ Interdit : " : "⚠️ Attention : "}
              {row.risk_note ?? "à vérifier avant d’acheter."}
            </p>
          ) : null}
        </div>
      </div>

      <dl className="m-0 grid grid-cols-3 gap-2 text-sm">
        <div>
          <dt className="text-xs text-subtle">{row.bought_price_cents != null ? "Payé" : "Prix Temu"}</dt>
          <dd className="m-0 font-semibold tabular-nums">{formatCents(row.bought_price_cents ?? row.temu_price_cents)}</dd>
          {row.temu_sales ? <dd className="m-0 text-xs text-subtle">{row.temu_sales}</dd> : null}
        </div>
        <div>
          <dt className="text-xs text-subtle">Revente Vinted</dt>
          <dd className="m-0 font-semibold tabular-nums">{formatCents(m.saleCents)}</dd>
          <dd className="m-0 text-xs text-subtle">
            {m.saleSource === "vinted"
              ? `relevé : ${row.vinted_prices_cents.length} annonces, ${formatCents(vintedTypical)} demandé`
              : row.resale_low_cents != null && row.resale_high_cents != null
                ? `estimé ${formatCents(row.resale_low_cents, { round: true })} à ${formatCents(row.resale_high_cents, { round: true })}`
                : "estimation"}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-subtle">Bénéfice</dt>
          <dd className={cn("m-0 font-bold tabular-nums", (m.profitCents ?? 0) > 0 ? "text-[#1d6b37]" : "text-[#a1281b]")}>{formatCents(m.profitCents)}</dd>
          {m.roi != null ? <dd className="m-0 text-xs text-subtle">{m.roi >= 0 ? `+${Math.round(m.roi * 100)} % de la mise` : "à perte"}</dd> : null}
        </div>
      </dl>

      {row.analyzed_at ? (
        <p className="m-0 text-xs text-subtle">
          <span title="Demande sur Vinted">{"★".repeat(row.demand ?? 0)}{"☆".repeat(5 - (row.demand ?? 0))}</span>
          {row.sell_speed ? ` · se vend en ${row.sell_speed.replace(/^en /, "")}` : ""}
          {row.reasoning ? ` · ${row.reasoning}` : ""}
        </p>
      ) : null}

      <div className="flex flex-wrap items-center gap-1.5 text-sm">
        <a className="rounded-full border border-line-strong px-3 py-1 no-underline hover:bg-sunken" href={row.temu_url ?? temuSearchUrl(query)} target="_blank" rel="noreferrer">
          Voir sur Temu
        </a>
        <a className="rounded-full border border-line-strong px-3 py-1 no-underline hover:bg-sunken" href={vintedSearchUrl(query)} target="_blank" rel="noreferrer" title="Sur ordinateur, l’extension Vendia peut relever les prix de cette page">
          Vérifier sur Vinted
        </a>
        {row.status !== "garde" && row.status !== "achete" ? (
          <button type="button" className="rounded-full border border-line-strong px-3 py-1 hover:bg-sunken" onClick={() => run(() => setSourcingStatus(row.id, "garde"))}>
            Garder
          </button>
        ) : null}
        {row.status !== "ecarte" ? (
          <button type="button" className="rounded-full border border-line-strong px-3 py-1 hover:bg-sunken" onClick={() => run(() => setSourcingStatus(row.id, "ecarte"))}>
            Écarter
          </button>
        ) : (
          <button type="button" className="rounded-full border border-line-strong px-3 py-1 hover:bg-sunken" onClick={() => run(() => setSourcingStatus(row.id, "nouveau"))}>
            Remettre
          </button>
        )}
        <details className="relative">
          <summary className="cursor-pointer list-none rounded-full border border-line-strong px-3 py-1 hover:bg-sunken">Plus…</summary>
          <div className="mt-2 flex flex-col gap-2 rounded-md border border-line bg-surface p-3">
            <form
              className="flex items-center gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                run(() => saveBoughtPrice(row.id, price));
              }}
            >
              <label className="text-xs text-subtle" htmlFor={`paid-${row.id}`}>
                Acheté pour
              </label>
              <input id={`paid-${row.id}`} inputMode="decimal" className="h-8 w-20 rounded-md border border-line-strong px-2 text-sm" value={price} onChange={(e) => setPrice(e.target.value)} placeholder="€" />
              <button type="submit" className="rounded-full bg-pin px-3 py-1 text-xs font-semibold text-white">
                OK
              </button>
            </form>
            <button type="button" className="text-left text-xs underline" onClick={reanalyze}>
              Refaire l’estimation
            </button>
            <button type="button" className="text-left text-xs text-[#a1281b] underline" onClick={() => run(() => deleteSourcing([row.id]))}>
              Supprimer de la liste
            </button>
          </div>
        </details>
      </div>
      {error ? <p className="m-0 text-xs text-[#a1281b]">{error}</p> : null}
    </Card>
  );
}
