"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { cn } from "@/components/ui/cn";
import { saveMeasures } from "./actions";

export interface MeasureRow {
  id: string;
  code: string;
  title: string | null;
  category: string | null;
  size: string | null;
  thumbUrl: string | null;
  /** Mesures attendues pour la catégorie, dans l'ordre. */
  fields: { key: string; label: string }[];
  values: Record<string, number>;
}

type RowState = "idle" | "saving" | "saved" | { size: string } | { error: string };

/**
 * Saisie des mesures au clavier : tapez le chiffre, Entrée passe à la case
 * suivante (puis à l'article suivant). Chaque article s'enregistre dès qu'on le quitte.
 */
export function MeasuresSheet({ rows }: { rows: MeasureRow[] }) {
  const [draft, setDraft] = useState<Record<string, Record<string, string>>>(() =>
    Object.fromEntries(rows.map((r) => [r.id, Object.fromEntries(r.fields.map((f) => [f.key, r.values[f.key] != null ? String(r.values[f.key]).replace(".", ",") : ""]))])),
  );
  const [dirty, setDirty] = useState<Set<string>>(new Set());
  const [state, setState] = useState<Record<string, RowState>>({});
  const tableRef = useRef<HTMLTableElement>(null);

  const save = async (id: string) => {
    if (!dirty.has(id)) return;
    setState((s) => ({ ...s, [id]: "saving" }));
    const r = await saveMeasures(id, draft[id]);
    setState((s) => ({ ...s, [id]: r.error ? { error: r.error } : r.size ? { size: r.size } : "saved" }));
    if (!r.error)
      setDirty((d) => {
        const n = new Set(d);
        n.delete(id);
        return n;
      });
  };

  const focusNext = (from: HTMLInputElement, back = false) => {
    const all = [...(tableRef.current?.querySelectorAll<HTMLInputElement>("input[data-measure]") ?? [])];
    const next = all[all.indexOf(from) + (back ? -1 : 1)];
    if (next) {
      next.focus();
      next.select();
    } else from.blur();
  };

  return (
    <div className="overflow-x-auto rounded-lg border border-line bg-surface">
      <table ref={tableRef} className="w-full border-collapse text-sm">
        <tbody>
          {rows.map((r) => {
            const st = state[r.id];
            return (
              <tr
                key={r.id}
                className="border-b border-line align-top last:border-0"
                onBlur={(e) => {
                  // On quitte l'article (pas juste une case) : enregistrement.
                  if (!e.currentTarget.contains(e.relatedTarget as Node | null)) void save(r.id);
                }}
              >
                <td className="w-[300px] px-4 py-3">
                  <Link href={`/articles/${r.code}`} className="flex items-center gap-3 no-underline" tabIndex={-1}>
                    {r.thumbUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element -- lien signé temporaire
                      <img src={r.thumbUrl} alt="" className="size-14 shrink-0 rounded-sm object-cover" />
                    ) : (
                      <span className="size-14 shrink-0 rounded-sm bg-placeholder" />
                    )}
                    <span className="flex min-w-0 flex-col">
                      <span className="truncate font-[550]">{r.title ?? "Sans titre"}</span>
                      <span className="font-mono text-xs text-subtle">
                        {r.code}
                        {r.size ? ` · taille ${r.size}` : ""}
                      </span>
                      <span className="text-xs text-subtle">{r.category}</span>
                    </span>
                  </Link>
                </td>
                <td className="px-4 py-3">
                  {r.fields.length === 0 ? (
                    <span className="text-sm text-subtle">
                      Pas de catégorie : <Link href={`/articles/${r.code}/modifier`}>la choisir</Link> pour savoir quoi mesurer.
                    </span>
                  ) : (
                    <div className="flex flex-wrap gap-3">
                      {r.fields.map((f) => (
                        <label key={f.key} className="flex w-[118px] flex-col gap-1 text-xs font-[550] text-muted">
                          {f.label}
                          <span className="relative">
                            <input
                              data-measure
                              inputMode="decimal"
                              autoComplete="off"
                              value={draft[r.id][f.key]}
                              onChange={(e) => {
                                const v = e.target.value;
                                setDraft((d) => ({ ...d, [r.id]: { ...d[r.id], [f.key]: v } }));
                                setDirty((d) => new Set(d).add(r.id));
                                setState((s) => ({ ...s, [r.id]: "idle" }));
                              }}
                              onKeyDown={(e) => {
                                if (e.key === "Enter") {
                                  e.preventDefault();
                                  focusNext(e.currentTarget, e.shiftKey);
                                }
                              }}
                              onFocus={(e) => e.currentTarget.select()}
                              className="h-[38px] w-full rounded-md border border-line-strong bg-surface pr-8 pl-3 text-sm tabular-nums text-ink outline-none focus:border-pin focus:shadow-[0_0_0_3px_rgb(14_107_79/0.15)]"
                            />
                            <span className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 text-xs text-subtle">cm</span>
                          </span>
                        </label>
                      ))}
                    </div>
                  )}
                </td>
                <td className="w-[150px] px-4 py-3 text-right text-xs">
                  <span
                    className={cn(
                      (st === "saved" || (typeof st === "object" && "size" in st)) && "text-pin-ink",
                      typeof st === "object" && "text-warn-ink",
                      (st === "saving" || st === "idle" || !st) && "text-subtle",
                    )}
                  >
                    {st === "saving" ? "Enregistrement…" : st === "saved" ? "✓ Enregistré" : typeof st === "object" ? ("size" in st ? `✓ Taille ${st.size}` : st.error) : dirty.has(r.id) ? "à enregistrer" : ""}
                  </span>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
