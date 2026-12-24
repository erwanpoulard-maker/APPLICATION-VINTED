"use client";

import { useRef, useState, useTransition } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { cn } from "@/components/ui/cn";
import { formatCents } from "@/lib/money";
import { parseCount, type Verdict, type VerdictKind } from "@/lib/domain/performance";
import { saveStats, type StatEntry } from "./actions";

export interface StatsRow {
  id: string;
  code: string;
  title: string | null;
  brand: string | null;
  priceCents: number | null;
  thumbUrl: string | null;
  listingId: string | null;
  daysOnline: number | null;
  views: number | null;
  favorites: number | null;
  viewsPerDay: number | null;
  favRate: number | null;
  todayDone: boolean;
  verdict: Verdict;
}

const TONES: Record<Verdict["tone"], string> = {
  neutral: "border-line-strong bg-sunken text-muted",
  good: "border-ciel bg-pin-soft text-pin",
  warn: "border-warn-line bg-warn-soft text-warn-ink",
  bad: "border-danger bg-danger-soft text-danger",
};

export function VerdictBadge({ verdict }: { verdict: Verdict }) {
  return <span className={cn("inline-flex items-center border px-2 py-0.5 text-xs font-bold", TONES[verdict.tone])}>{verdict.label}</span>;
}

const FILTERS: { id: "tout" | VerdictKind; label: string }[] = [
  { id: "tout", label: "Toutes" },
  { id: "hesitent", label: "Des gens hésitent" },
  { id: "pas_aimee", label: "Vues pas aimées" },
  { id: "peu_vue", label: "Peu vues" },
  { id: "a_saisir", label: "Chiffres à noter" },
];

/**
 * Saisie rapide : pour chaque annonce en vente, recopier les vues et favoris
 * affichés par Vinted. Entrée passe à la case suivante. Un seul bouton
 * enregistre tout ; le conseil se met à jour aussitôt.
 */
export function StatsSheet({ rows }: { rows: StatsRow[] }) {
  const [draft, setDraft] = useState<Record<string, { v: string; f: string }>>({});
  const [filter, setFilter] = useState<(typeof FILTERS)[number]["id"]>("tout");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  const form = useRef<HTMLDivElement>(null);

  const shown = filter === "tout" ? rows : rows.filter((r) => r.verdict.kind === filter);
  const set = (id: string, key: "v" | "f", value: string) => {
    setMsg(null);
    setDraft((d) => ({ ...d, [id]: { v: d[id]?.v ?? "", f: d[id]?.f ?? "", [key]: value } }));
  };
  const touched = Object.entries(draft).filter(([, d]) => d.v.trim() || d.f.trim());

  const save = () => {
    const entries: StatEntry[] = [];
    for (const [id, d] of touched) {
      const row = rows.find((r) => r.id === id)!;
      const views = parseCount(d.v);
      const favorites = parseCount(d.f);
      if (views === undefined || favorites === undefined) {
        setMsg({ ok: false, text: `${row.code} : tape seulement des chiffres.` });
        return;
      }
      entries.push({ itemId: id, listingId: row.listingId, views: views ?? row.views, favorites: favorites ?? row.favorites });
    }
    start(async () => {
      const res = await saveStats(entries);
      if (res.error) setMsg({ ok: false, text: res.error });
      else {
        setDraft({});
        setMsg({ ok: true, text: `${res.saved} annonce${(res.saved ?? 0) > 1 ? "s" : ""} mise${(res.saved ?? 0) > 1 ? "s" : ""} à jour.` });
      }
    });
  };

  const next = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== "Enter") return;
    e.preventDefault();
    const inputs = [...(form.current?.querySelectorAll<HTMLInputElement>("input[data-stat]") ?? [])];
    const i = inputs.indexOf(e.currentTarget);
    if (i >= 0 && i < inputs.length - 1) inputs[i + 1].focus();
    else save();
  };

  return (
    <div className="flex flex-col gap-3" ref={form}>
      <nav aria-label="Filtre" className="flex flex-wrap gap-1.5">
        {FILTERS.map((f) => {
          const count = f.id === "tout" ? rows.length : rows.filter((r) => r.verdict.kind === f.id).length;
          if (f.id !== "tout" && count === 0) return null;
          return (
            <button
              key={f.id}
              type="button"
              onClick={() => setFilter(f.id)}
              className={cn(
                " border px-3 py-1.5 text-sm font-bold transition-colors",
                filter === f.id ? "border-ink bg-ink text-white" : "border-line-strong bg-surface text-muted hover:bg-sunken",
              )}
            >
              {f.label} <span className="opacity-70">{count}</span>
            </button>
          );
        })}
      </nav>

      <ul className="m-0 flex list-none flex-col gap-2 p-0">
        {shown.map((r) => (
          <li key={r.id} className="flex flex-col gap-2.5 border border-line bg-surface p-3 sm:flex-row sm:items-center sm:gap-4">
            <Link href={`/articles/${r.code}`} className="flex min-w-0 flex-1 items-center gap-3 no-underline">
              {r.thumbUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={r.thumbUrl} alt="" className="size-14 shrink-0 object-cover" />
              ) : (
                <span className="size-14 shrink-0 bg-sunken" />
              )}
              <span className="flex min-w-0 flex-col gap-0.5">
                <span className="truncate text-sm font-bold">{r.title ?? "Article sans titre"}</span>
                <span className="font-mono text-xs text-subtle">
                  {r.code} · {formatCents(r.priceCents)}
                  {r.daysOnline != null ? ` · en ligne depuis ${r.daysOnline} j` : ""}
                </span>
                <span className="flex flex-wrap items-center gap-2 pt-0.5">
                  <VerdictBadge verdict={r.verdict} />
                  {r.views != null || r.favorites != null ? (
                    <span className="text-xs tabular-nums text-subtle">
                      {r.views ?? "?"} vues · {r.favorites ?? "?"} favoris
                      {r.viewsPerDay != null ? ` · +${String(r.viewsPerDay).replace(".", ",")} vues/jour` : ""}
                    </span>
                  ) : null}
                </span>
              </span>
            </Link>
            <p className="m-0 text-xs text-muted sm:max-w-[300px]">{r.verdict.advice}</p>
            <div className="flex shrink-0 items-end gap-2">
              {(["v", "f"] as const).map((k) => (
                <label key={k} className="flex flex-col gap-1 text-xs font-bold text-subtle">
                  {k === "v" ? "Vues" : "Favoris"}
                  <input
                    data-stat
                    inputMode="numeric"
                    value={draft[r.id]?.[k] ?? ""}
                    onChange={(e) => set(r.id, k, e.target.value)}
                    onKeyDown={next}
                    placeholder={String((k === "v" ? r.views : r.favorites) ?? "")}
                    className="h-10 w-[76px] border border-line-strong bg-surface px-2.5 text-right text-sm tabular-nums outline-none focus:border-pin"
                  />
                </label>
              ))}
              {r.todayDone ? <span className="pb-3 text-xs text-pin" title="Relevé fait aujourd’hui">✓</span> : null}
            </div>
          </li>
        ))}
      </ul>

      <div className="sticky bottom-[calc(env(safe-area-inset-bottom)+84px)] z-10 flex flex-wrap items-center gap-3 border border-line bg-surface/95 p-3 backdrop-blur md:bottom-3">
        <Button variant="primary" onClick={save} disabled={pending || touched.length === 0}>
          {pending ? "Enregistrement…" : touched.length ? `Enregistrer ${touched.length} annonce${touched.length > 1 ? "s" : ""}` : "Enregistrer"}
        </Button>
        {msg ? <span className={cn("text-sm", msg.ok ? "text-pin" : "text-danger")}>{msg.text}</span> : <span className="text-xs text-subtle">Entrée passe à la case suivante.</span>}
      </div>
    </div>
  );
}
