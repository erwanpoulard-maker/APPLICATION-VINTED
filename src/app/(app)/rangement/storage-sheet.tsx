"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { StepButtons } from "../articles/step-buttons";
import { StatusBadge } from "@/components/ui/status-badge";
import { cn } from "@/components/ui/cn";
import type { StorageRow } from "@/lib/data/storage";
import { PhotoCheckNote } from "../articles/photo-check-note";
import { saveLocation } from "./actions";
import { EditableRow } from "@/components/ui/edit-on-double-click";

type RowState = "saving" | "saved" | { error: string };

const INPUT =
  "h-[38px] w-full rounded-md border border-line-strong bg-surface px-3 text-sm text-ink outline-none focus:border-pin focus:shadow-[0_0_0_3px_rgb(14_107_79/0.15)]";

/**
 * Saisie des emplacements au clavier : tapez « Bac 3 », Entrée enregistre et
 * passe à l'article suivant. Ctrl+D recopie l'emplacement de l'article du dessus.
 * Cochez plusieurs articles pour les ranger d'un coup.
 */
export function StorageSheet({ rows, known }: { rows: StorageRow[]; known: string[] }) {
  const [values, setValues] = useState<Record<string, string>>(() => Object.fromEntries(rows.map((r) => [r.id, r.location ?? ""])));
  const [saved, setSaved] = useState<Record<string, string>>(() => Object.fromEntries(rows.map((r) => [r.id, r.location ?? ""])));
  const [state, setState] = useState<Record<string, RowState>>({});
  const [checked, setChecked] = useState<Set<string>>(new Set());
  const [bulk, setBulk] = useState("");
  const [bulkMsg, setBulkMsg] = useState<string | null>(null);
  const [suggestions, setSuggestions] = useState(known);
  const listRef = useRef<HTMLTableSectionElement>(null);

  const remember = (loc: string | null | undefined) => {
    if (loc && !suggestions.includes(loc)) setSuggestions((s) => [...s, loc].sort((a, b) => a.localeCompare(b, "fr", { numeric: true })));
  };

  const save = async (id: string) => {
    const value = values[id] ?? "";
    if (value.trim() === (saved[id] ?? "").trim()) return;
    setState((s) => ({ ...s, [id]: "saving" }));
    const r = await saveLocation([id], value);
    if (r.error) return setState((s) => ({ ...s, [id]: { error: r.error! } }));
    setSaved((s) => ({ ...s, [id]: r.location ?? "" }));
    setValues((v) => ({ ...v, [id]: r.location ?? "" }));
    setState((s) => ({ ...s, [id]: "saved" }));
    remember(r.location);
  };

  const focusRow = (from: HTMLInputElement, step: number) => {
    const all = [...(listRef.current?.querySelectorAll<HTMLInputElement>("input[data-location]") ?? [])];
    const next = all[all.indexOf(from) + step];
    if (next) {
      next.focus();
      next.select();
    } else from.blur();
  };

  const applyBulk = async () => {
    const ids = [...checked];
    if (ids.length === 0) return;
    setBulkMsg("Enregistrement…");
    const r = await saveLocation(ids, bulk);
    if (r.error) return setBulkMsg(r.error);
    const loc = r.location ?? "";
    setValues((v) => ({ ...v, ...Object.fromEntries(ids.map((id) => [id, loc])) }));
    setSaved((s) => ({ ...s, ...Object.fromEntries(ids.map((id) => [id, loc])) }));
    setState((s) => ({ ...s, ...Object.fromEntries(ids.map((id) => [id, "saved" as const])) }));
    remember(r.location);
    setBulkMsg(`✓ ${ids.length} article${ids.length > 1 ? "s" : ""} ${loc ? `rangé${ids.length > 1 ? "s" : ""} dans « ${loc} »` : "sans emplacement"}`);
  };

  const allChecked = checked.size === rows.length && rows.length > 0;
  const toggleAll = () => setChecked(allChecked ? new Set() : new Set(rows.map((r) => r.id)));

  return (
    <div className="flex flex-col gap-3">
      <datalist id="emplacements">
        {suggestions.map((s) => (
          <option key={s} value={s} />
        ))}
      </datalist>

      <div className="flex flex-wrap items-center gap-2 rounded-lg border border-line bg-surface px-4 py-3">
        {checked.size === 0 ? (
          <span className="text-sm text-subtle">
            <span className="md:hidden">Touchez le champ « Emplacement » d’un article pour le ranger, ou cochez-en plusieurs pour les ranger au même endroit d’un coup.</span>
            <span className="hidden md:inline">Tapez l’emplacement dans la colonne de droite (Entrée passe à la ligne suivante), ou cochez plusieurs articles pour les ranger au même endroit d’un coup.</span>
          </span>
        ) : (
          <>
            <span className="text-sm font-[550]">
              {checked.size} coché{checked.size > 1 ? "s" : ""}
            </span>
            <form
              className="flex items-center gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                void applyBulk();
              }}
            >
              <input
                list="emplacements"
                value={bulk}
                onChange={(e) => {
                  setBulk(e.target.value);
                  setBulkMsg(null);
                }}
                placeholder="Bac 3"
                aria-label="Emplacement pour les articles cochés"
                className={cn(INPUT, "w-[180px]")}
              />
              <Button type="submit" variant="primary">
                Ranger ici
              </Button>
            </form>
            {bulkMsg ? <span className="text-xs text-pin-ink">{bulkMsg}</span> : null}
            <Button variant="ghost" className="ml-auto" onClick={() => setChecked(new Set())}>
              Tout décocher
            </Button>
          </>
        )}
      </div>

      <div className="rounded-lg border border-line bg-surface md:overflow-x-auto">
        <table className="block w-full border-collapse text-sm md:table">
          <thead className="hidden md:table-header-group">
            <tr className="border-b border-line text-left text-xs font-[550] text-subtle">
              <th className="w-10 py-2.5 pl-4">
                <input type="checkbox" checked={allChecked} onChange={toggleAll} aria-label="Tout cocher" className="size-4 accent-[#0e6b4f]" />
              </th>
              <th className="px-3 py-2.5 font-[550]">Article</th>
              <th className="px-3 py-2.5 font-[550]">Statut</th>
              <th className="px-3 py-2.5 font-[550]">Étape suivante</th>
              <th className="px-3 py-2.5 font-[550]">Emplacement</th>
              <th className="w-[110px] px-3 py-2.5" />
            </tr>
          </thead>
          <tbody ref={listRef} className="block md:table-row-group">
            {rows.map((r) => {
              const st = state[r.id];
              const dirty = (values[r.id] ?? "").trim() !== (saved[r.id] ?? "").trim();
              return (
                <EditableRow
                  key={r.id}
                  code={r.code}
                  className={cn(
                    // Téléphone : chaque ligne devient une carte (case + article, puis statut, étape et emplacement).
                    "flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-line px-3 py-3 last:border-0 md:table-row md:p-0",
                    checked.has(r.id) && "bg-pin-soft",
                  )}
                >
                  <td className="flex md:table-cell md:py-2 md:pl-4">
                    <input
                      type="checkbox"
                      tabIndex={-1}
                      checked={checked.has(r.id)}
                      onChange={() =>
                        setChecked((c) => {
                          const n = new Set(c);
                          if (n.has(r.id)) n.delete(r.id);
                          else n.add(r.id);
                          return n;
                        })
                      }
                      aria-label={`Cocher ${r.code}`}
                      className="size-5 accent-[#0e6b4f] md:size-4"
                    />
                  </td>
                  <td className="w-[calc(100%-2rem)] min-w-0 md:w-auto md:px-3 md:py-2">
                    <Link href={`/articles?ouvert=${encodeURIComponent(r.code)}`} tabIndex={-1} className="flex items-center gap-3 no-underline">
                      {r.thumbUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element -- lien signé temporaire
                        <img src={r.thumbUrl} alt="" className="size-14 shrink-0 rounded-sm object-cover md:size-11" />
                      ) : (
                        <span className="size-14 shrink-0 rounded-sm bg-placeholder md:size-11" />
                      )}
                      <span className="flex min-w-0 flex-col">
                        <span className="font-mono text-[15px] font-[650] tracking-[-0.01em]">{r.code}</span>
                        <span className="truncate text-xs text-subtle">
                          {[r.brand, r.size ? `taille ${r.size}` : null, r.title].filter(Boolean).join(" · ") || "Sans titre"}
                        </span>
                      </span>
                    </Link>
                    {r.photoNote ? (
                      <div className="mt-1.5">
                        <PhotoCheckNote itemId={r.id} sentence={r.photoNote} compact />
                      </div>
                    ) : null}
                  </td>
                  <td className="pl-8 md:table-cell md:px-3 md:py-2">
                    <StatusBadge status={r.status} />
                    {r.missing.length ? <span className="mt-1 block text-xs text-subtle">manque : {r.missing.join(", ")}</span> : null}
                  </td>
                  <td className="md:table-cell md:px-3 md:py-2">
                    <StepButtons itemId={r.id} status={r.status} priceCents={r.priceCents} muted={r.missing.length > 0} />
                  </td>
                  <td className="w-full pl-8 md:table-cell md:w-[240px] md:px-3 md:py-2">
                    <input
                      data-location
                      list="emplacements"
                      autoComplete="off"
                      value={values[r.id] ?? ""}
                      placeholder="—"
                      aria-label={`Emplacement de ${r.code}`}
                      onChange={(e) => {
                        const v = e.target.value;
                        setValues((s) => ({ ...s, [r.id]: v }));
                        setState((s) => {
                          const n = { ...s };
                          delete n[r.id];
                          return n;
                        });
                      }}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          focusRow(e.currentTarget, e.shiftKey ? -1 : 1);
                        } else if (e.key === "ArrowDown" && !e.altKey) {
                          // Laisse la liste des propositions s'ouvrir avec Alt+↓.
                          e.preventDefault();
                          focusRow(e.currentTarget, 1);
                        } else if (e.key === "ArrowUp" && !e.altKey) {
                          e.preventDefault();
                          focusRow(e.currentTarget, -1);
                        } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "d") {
                          // Comme dans Excel : recopie la valeur du dessus.
                          e.preventDefault();
                          const idx = rows.findIndex((x) => x.id === r.id);
                          const above = idx > 0 ? values[rows[idx - 1].id] : "";
                          if (above) setValues((s) => ({ ...s, [r.id]: above }));
                        }
                      }}
                      onFocus={(e) => e.currentTarget.select()}
                      onBlur={() => void save(r.id)}
                      className={INPUT}
                    />
                  </td>
                  <td className="pl-8 text-xs empty:hidden md:table-cell md:px-3 md:py-2 md:text-right">
                    <span className={cn("text-subtle", st === "saved" && "text-pin-ink", typeof st === "object" && "text-warn-ink")}>
                      {st === "saving" ? "Enregistrement…" : st === "saved" ? "✓ Rangé" : typeof st === "object" ? st.error : dirty ? "à enregistrer" : ""}
                    </span>
                  </td>
                </EditableRow>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
