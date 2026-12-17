"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { cn } from "@/components/ui/cn";
import { MEASURE_HELP, resolveCategory, type MeasureKey } from "@/lib/catalog/vinted";
import { CategoryPicker } from "../articles/category-picker";
import { saveMeasures, setItemCategory } from "./actions";
import { MeasureDiagram, shapeFor } from "./measure-diagram";
import { measuredSize } from "@/lib/sizing/measured";
import type { SizeGuide } from "@/lib/sizing/jeans";

export interface MeasureRow {
  id: string;
  code: string;
  title: string | null;
  category: string | null;
  /** La catégorie est dans le catalogue Vinted (sinon il faut la choisir). */
  categoryKnown?: boolean;
  size: string | null;
  /** Clé du catalogue et marque : pour déduire la taille des mesures. */
  categoryKey?: string | null;
  brand?: string | null;
  thumbUrl: string | null;
  /** Mesures attendues pour la catégorie, dans l'ordre. */
  fields: { key: string; label: string }[];
  values: Record<string, number>;
}

type RowState = "idle" | "saving" | "saved" | { size: string } | { error: string };

const toText = (v: number | undefined) => (v != null ? String(v).replace(".", ",") : "");

/**
 * Saisie des mesures, un article par carte : la photo et le numéro à gauche,
 * puis une case par mesure, avec son nom en gros et un schéma qui montre où
 * mesurer. Entrée passe à la case suivante (puis à l'article suivant).
 * Chaque article s'enregistre tout seul dès qu'on le quitte.
 */
const toNumber = (t: string | undefined) => {
  const v = Number((t ?? "").trim().replace(",", ".").replace(/\s*cm$/i, ""));
  return Number.isFinite(v) && v > 0 ? v : undefined;
};

export function MeasuresSheet({ rows: initialRows, guides = null }: { rows: MeasureRow[]; guides?: SizeGuide[] | null }) {
  const [rows, setRows] = useState(initialRows);
  const [draft, setDraft] = useState<Record<string, Record<string, string>>>(() =>
    Object.fromEntries(initialRows.map((r) => [r.id, Object.fromEntries(r.fields.map((f) => [f.key, toText(r.values[f.key])]))])),
  );
  const [dirty, setDirty] = useState<Set<string>>(new Set());
  const [state, setState] = useState<Record<string, RowState>>({});
  /** Taille retouchée sur la page (absente = pas touchée). */
  const [sizeDraft, setSizeDraft] = useState<Record<string, string>>({});
  const [picking, setPicking] = useState<Record<string, string | null>>({});
  const listRef = useRef<HTMLOListElement>(null);

  const save = async (id: string) => {
    if (!dirty.has(id)) return;
    setState((s) => ({ ...s, [id]: "saving" }));
    const r = await saveMeasures(id, draft[id], id in sizeDraft ? sizeDraft[id] : undefined);
    setState((s) => ({ ...s, [id]: r.error ? { error: r.error } : r.size ? { size: r.size } : "saved" }));
    if (!r.error) {
      if (id in sizeDraft || r.size) setRows((all) => all.map((x) => (x.id === id ? { ...x, size: id in sizeDraft ? sizeDraft[id].trim() || null : (r.size ?? x.size) } : x)));
      setSizeDraft((d) => {
        const n = { ...d };
        delete n[id];
        return n;
      });
    }
    if (!r.error)
      setDirty((d) => {
        const n = new Set(d);
        n.delete(id);
        return n;
      });
  };

  const chooseCategory = async (row: MeasureRow, key: string | null) => {
    setPicking((p) => ({ ...p, [row.id]: key }));
    // On n'enregistre qu'une catégorie finale (« Jeans slim »), pas un rayon.
    if (!key || !resolveCategory(key)?.isLeaf) return;
    setState((s) => ({ ...s, [row.id]: "saving" }));
    const r = await setItemCategory(row.id, key);
    if (r.error || !r.fields) return setState((s) => ({ ...s, [row.id]: { error: r.error ?? "Erreur" } }));
    setState((s) => ({ ...s, [row.id]: "idle" }));
    setRows((all) => all.map((x) => (x.id === row.id ? { ...x, category: r.category ?? x.category, categoryKey: key, categoryKnown: true, fields: r.fields! } : x)));
    setDraft((d) => ({ ...d, [row.id]: Object.fromEntries(r.fields!.map((f) => [f.key, d[row.id]?.[f.key] ?? ""])) }));
  };

  const focusNext = (from: HTMLInputElement, back = false) => {
    const all = [...(listRef.current?.querySelectorAll<HTMLInputElement>("input[data-measure]") ?? [])];
    const next = all[all.indexOf(from) + (back ? -1 : 1)];
    if (next) {
      next.focus();
      next.select();
      next.scrollIntoView({ block: "nearest", behavior: "smooth" });
    } else from.blur();
  };

  return (
    <ol ref={listRef} className="m-0 flex list-none flex-col gap-3 p-0">
      {rows.map((r) => {
        const st = state[r.id];
        const shape = shapeFor(r.fields.map((f) => f.key));
        const leafPending = r.fields.length === 0 && !r.categoryKnown;
        return (
          <li
            key={r.id}
            className="flex flex-col gap-4 rounded-lg border border-line bg-surface p-4 focus-within:border-pin md:flex-row"
            onBlur={(e) => {
              // On quitte l'article (pas juste une case) : enregistrement.
              if (!e.currentTarget.contains(e.relatedTarget as Node | null)) void save(r.id);
            }}
          >
            <Link href={`/articles/${r.code}`} className="flex shrink-0 items-start gap-3 no-underline md:w-[230px]" tabIndex={-1}>
              {r.thumbUrl ? (
                // eslint-disable-next-line @next/next/no-img-element -- lien signé temporaire
                <img src={r.thumbUrl} alt="" className="size-20 shrink-0 rounded-md object-cover" />
              ) : (
                <span className="size-20 shrink-0 rounded-md bg-placeholder" />
              )}
              <span className="flex min-w-0 flex-col gap-0.5">
                <span className="font-mono text-[17px] font-[650] tracking-[-0.01em] text-ink">{r.code}</span>
                <span className="line-clamp-2 text-sm text-ink">{r.title ?? "Sans titre"}</span>
                {r.size ? <span className="text-xs text-subtle">Taille {r.size}</span> : null}
              </span>
            </Link>

            <div className="flex min-w-0 flex-1 flex-col gap-2">
              {r.fields.length === 0 && r.categoryKnown ? (
                <span className="text-sm text-subtle">
                  {r.category} : pas de mesure utile pour cette catégorie. <Link href={`/articles/${r.code}/modifier`}>Changer la catégorie</Link>
                </span>
              ) : leafPending ? (
                <div className="flex flex-col gap-2 rounded-md border border-warn-line bg-warn-soft p-3">
                  <span className="text-sm text-warn-ink">
                    <strong>D’abord, quel type d’article ?</strong> Choisissez Femme, Homme ou Enfant puis la catégorie : les cases de mesure apparaissent ici.
                  </span>
                  <CategoryPicker id={`cat-${r.id}`} compact value={picking[r.id] ?? null} onChange={(key) => void chooseCategory(r, key)} />
                </div>
              ) : (
                <>
                  <span className="text-xs text-subtle">
                    {r.category} · mesures à plat, en cm. Une case vide ne s’affiche pas dans l’annonce.
                  </span>
                  <div className="grid gap-2.5 sm:grid-cols-2 xl:grid-cols-3">
                    {r.fields.map((f) => (
                      <label key={f.key} className="flex items-center gap-3 rounded-md border border-line p-2.5 focus-within:border-pin focus-within:bg-pin-soft">
                        <MeasureDiagram measure={f.key as MeasureKey} shape={shape} />
                        <span className="flex min-w-0 flex-1 flex-col gap-1">
                          <span className="text-[14px] font-[650] text-ink">{f.label}</span>
                          <span className="text-[11.5px] leading-tight text-subtle">{MEASURE_HELP[f.key as MeasureKey]}</span>
                          <span className="relative mt-0.5">
                            <input
                              data-measure
                              inputMode="decimal"
                              autoComplete="off"
                              placeholder="—"
                              aria-label={`${f.label} de ${r.code}, en cm`}
                              value={draft[r.id]?.[f.key] ?? ""}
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
                              className="h-[40px] w-full rounded-md border border-line-strong bg-surface pr-9 pl-3 text-[16px] tabular-nums text-ink outline-none focus:border-pin focus:shadow-[0_0_0_3px_rgb(14_107_79/0.15)]"
                            />
                            <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-sm text-subtle">cm</span>
                          </span>
                        </span>
                      </label>
                    ))}
                  </div>
                  <SizeFromMeasures
                    row={r}
                    guides={guides}
                    measures={Object.fromEntries(r.fields.map((f) => [f.key, toNumber(draft[r.id]?.[f.key])]))}
                    draft={sizeDraft[r.id]}
                    onChange={(v) => {
                      setSizeDraft((d) => ({ ...d, [r.id]: v }));
                      setDirty((d) => new Set(d).add(r.id));
                      setState((s) => ({ ...s, [r.id]: "idle" }));
                    }}
                  />
                </>
              )}
            </div>

            <div className="flex shrink-0 flex-col items-end justify-between gap-2 text-right text-xs md:w-[120px]">
              <span
                className={cn(
                  (st === "saved" || (typeof st === "object" && "size" in st)) && "font-[550] text-pin-ink",
                  typeof st === "object" && "error" in st && "text-warn-ink",
                  (st === "saving" || st === "idle" || !st) && "text-subtle",
                )}
              >
                {st === "saving"
                  ? "Enregistrement…"
                  : st === "saved"
                    ? "✓ Enregistré"
                    : typeof st === "object"
                      ? "size" in st
                        ? `✓ Enregistré · taille ${st.size}`
                        : st.error
                      : dirty.has(r.id)
                        ? "s’enregistre en passant à l’article suivant"
                        : ""}
              </span>
              {dirty.has(r.id) ? (
                <Button type="button" variant="ghost" onClick={() => void save(r.id)}>
                  Enregistrer
                </Button>
              ) : null}
            </div>
          </li>
        );
      })}
    </ol>
  );
}

/**
 * Taille déduite des mesures, en direct pendant la saisie, avec sa source.
 * Le vendeur garde la main : la case « Taille de l'annonce » reste modifiable.
 */
function SizeFromMeasures({
  row,
  guides,
  measures,
  draft,
  onChange,
}: {
  row: MeasureRow;
  guides: SizeGuide[] | null;
  measures: Record<string, number | undefined>;
  draft: string | undefined;
  onChange: (v: string) => void;
}) {
  const result = measuredSize(guides, { categoryKey: row.categoryKey, brand: row.brand, sizeLabel: row.size }, measures);
  if (!result) return null;
  const value = draft ?? row.size ?? "";
  // Taille sûre et case pas touchée : elle s'enregistre toute seule avec les mesures.
  const auto = result.autoFill && draft === undefined && !!result.proposed;
  const offer = result.proposed && value !== result.proposed && !auto ? result.proposed : null;
  return (
    <div className="flex flex-col gap-1.5 rounded-md border border-pin/30 bg-pin-soft/50 p-2.5 text-sm">
      {result.label ? (
        <span>
          Taille d’après tes mesures : <strong className="font-[650]">{result.label}</strong>{" "}
          {result.precise ? (
            <span className="rounded bg-pin px-1.5 py-0.5 text-xs font-[550] text-white">sûre</span>
          ) : (
            <span className="rounded bg-warn-soft px-1.5 py-0.5 text-xs font-[550] text-warn-ink">approximative</span>
          )}
        </span>
      ) : null}
      {!result.precise && result.missing.length ? (
        <span className="text-xs text-warn-ink">Pour une taille sûre, ajoute : {result.missing.join(", ")}.</span>
      ) : null}
      <span className="text-xs text-subtle">{result.source}</span>
      {[...result.notes, ...(result.conflict ? [result.conflict] : [])].map((n) => (
        <span key={n} className="text-xs text-warn-ink">
          {n}
        </span>
      ))}
      <span className="flex flex-wrap items-center gap-2 pt-0.5">
        <label className="flex items-center gap-2 text-xs font-[550]">
          Taille de l’annonce
          <input
            value={value}
            onChange={(e) => onChange(e.target.value)}
            placeholder={auto ? result.proposed! : "vide"}
            aria-label={`Taille de ${row.code}`}
            className="h-8 w-44 rounded-md border border-line-strong bg-surface px-2 text-sm font-normal outline-none focus:border-pin"
          />
        </label>
        {offer ? (
          <Button type="button" variant="ghost" className="h-8" onClick={() => onChange(offer)}>
            Prendre {offer}
            {result.precise ? "" : " (approx.)"}
          </Button>
        ) : null}
        {auto ? <span className="text-xs text-subtle">s’enregistrera toute seule : {result.proposed} (tu peux la changer)</span> : null}
      </span>
    </div>
  );
}
