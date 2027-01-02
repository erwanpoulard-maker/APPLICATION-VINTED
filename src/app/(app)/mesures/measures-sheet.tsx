"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { ICI } from "@/components/ui/toast";
import { cn } from "@/components/ui/cn";
import { MEASURE_HELP, resolveCategory, type MeasureKey } from "@/lib/catalog/vinted";
import { CategoryPicker } from "../articles/category-picker";
import { saveMeasures, setItemCategory } from "./actions";
import { MeasureDiagram, shapeFor } from "./measure-diagram";
import { measuredSize, tailleEcrite } from "@/lib/sizing/measured";
import type { SizeGuide } from "@/lib/sizing/jeans";
import { Photo } from "@/components/revers/photo";
import { designer } from "@/lib/domain/numero";

export interface MeasureRow {
  id: string;
  code: string;
  numero: string | null;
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

export function MeasuresSheet({ rows: initialRows, guides = null, seul = false, onSaved }: {
  rows: MeasureRow[];
  guides?: SizeGuide[] | null;
  /** Un seul article, déjà présenté par la page : ni photo ni titre, et tout s'enregistre pendant la saisie. */
  seul?: boolean;
  onSaved?: () => void;
}) {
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

  const dernier = useRef({ draft, sizeDraft });
  useEffect(() => {
    dernier.current = { draft, sizeDraft };
  });

  const save = async (id: string) => {
    if (!dirty.has(id)) return;
    const envoye = { mesures: draft[id], taille: sizeDraft[id] };
    setState((s) => ({ ...s, [id]: "saving" }));
    const r = await saveMeasures(id, draft[id], id in sizeDraft ? sizeDraft[id] : undefined);
    setState((s) => ({ ...s, [id]: r.error ? { error: r.error } : r.size ? { size: r.size } : "saved" }));
    if (r.error) return;
    const values = Object.fromEntries(Object.entries(envoye.mesures).flatMap(([k, v]) => (toNumber(v) ? [[k, toNumber(v)!]] : [])));
    setRows((all) => all.map((x) => (x.id === id ? { ...x, values, size: id in sizeDraft ? sizeDraft[id].trim() || null : (r.size ?? x.size) } : x)));
    window.dispatchEvent(new Event(ICI));
    onSaved?.();
    // Tapé pendant l'enregistrement : ce n'est pas encore enregistré.
    if (dernier.current.draft[id] === envoye.mesures && dernier.current.sizeDraft[id] === envoye.taille) {
      setSizeDraft((d) => {
        const n = { ...d };
        delete n[id];
        return n;
      });
      setDirty((d) => {
        const n = new Set(d);
        n.delete(id);
        return n;
      });
    }
  };

  // Sur le téléphone, toucher un bouton ne quitte pas toujours la case : on n'attend pas.
  useEffect(() => {
    if (!seul || !dirty.size) return;
    const t = setTimeout(() => [...dirty].forEach((id) => void save(id)), 1200);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- seulement quand la saisie change
  }, [seul, draft, sizeDraft, dirty]);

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
    onSaved?.();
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
    <ol ref={listRef} className={cn("rv-mesures", seul && "rv-seul")}>
      {rows.map((r) => {
        const st = state[r.id];
        const shape = shapeFor(r.fields.map((f) => f.key));
        const leafPending = r.fields.length === 0 && !r.categoryKnown;
        return (
          <li
            key={r.id}
            onBlur={(e) => {
              // On quitte l'article (pas juste une case) : enregistrement.
              if (!e.currentTarget.contains(e.relatedTarget as Node | null)) void save(r.id);
            }}
          >
            {seul ? null : <Link href={`/articles/${r.code}`} className="rv-quoi" tabIndex={-1}>
              <span className="rv-image">
                <Photo src={r.thumbUrl} />
              </span>
              <span className="rv-nom">
                <b>{r.title ?? "Sans titre"}</b>
                <span>
                  {[r.numero && `N° ${r.numero}`, r.size && `taille ${r.size}`].filter(Boolean).join(", ")}
                </span>
              </span>
            </Link>}

            <div className="rv-saisie">
              {r.fields.length === 0 && r.categoryKnown ? (
                <span className="text-sm text-subtle">
                  {r.category} : pas de mesure utile pour cette catégorie. <Link href={`/articles/${r.code}/modifier`}>Changer la catégorie</Link>
                </span>
              ) : leafPending ? (
                <div className="flex flex-col gap-3">
                  <span>
                    <strong>D’abord, quel type d’article ?</strong> Choisissez Femme, Homme ou Enfant puis la catégorie : les cases de mesure apparaissent ici.
                  </span>
                  <CategoryPicker id={`cat-${r.id}`} compact value={picking[r.id] ?? null} onChange={(key) => void chooseCategory(r, key)} />
                </div>
              ) : (
                <>
                  <div className="rv-cases">
                    {r.fields.map((f) => (
                      <label key={f.key} >
                        <MeasureDiagram measure={f.key as MeasureKey} shape={shape} />
                        <span className="rv-leg">
                          <b>{f.label}</b>
                          <span>{MEASURE_HELP[f.key as MeasureKey]}</span>
                        </span>
                        <span className="rv-cm">
                            <input
                              data-measure
                              inputMode="decimal"
                              autoComplete="off"
                              aria-label={`${f.label} de ${designer({ numero: r.numero, titre: r.title })}, en cm`}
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
                              className="rv-nu"
                            />
                            <span>cm</span>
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

            <div className="rv-suivi">
              <span
                className={cn(
                  (st === "saved" || (typeof st === "object" && "size" in st)) && "font-bold text-pin-ink",
                  typeof st === "object" && "error" in st && "text-warn-ink",
                  (st === "saving" || st === "idle" || !st) && "text-subtle",
                )}
              >
                {st === "saving"
                  ? "Enregistrement…"
                  : st === "saved"
                    ? "Enregistré"
                    : typeof st === "object"
                      ? "size" in st
                        ? `Enregistré, taille ${st.size}`
                        : st.error
                      : dirty.has(r.id)
                        ? "Pas encore enregistré"
                        : ""}
              </span>
              {dirty.has(r.id) ? (
                <button type="button" className="rv-lien" onClick={() => void save(r.id)}>
                  Enregistrer
                </button>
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
  const item = { categoryKey: row.categoryKey, brand: row.brand, sizeLabel: row.size };
  const result = measuredSize(guides, { ...item, sizeLabel: tailleEcrite(guides, item, row.values) }, measures);
  if (!result) return null;
  // Case pas touchée : la taille s'enregistre toute seule avec les mesures.
  const auto = result.autoFill && draft === undefined && !!result.proposed;
  const value = draft ?? (auto ? result.proposed! : (row.size ?? ""));
  const offer = result.proposed && value !== result.proposed && !auto ? result.proposed : null;
  return (
    <div className="flex flex-col gap-2 bg-sunken p-4">
      {result.label ? (
        <span>
          Taille d’après ces mesures : <strong className="font-bold">{result.label}</strong>{" "}
          {result.precise ? (
            <span className="bg-pin px-1.5 py-0.5 text-xs font-bold text-white">sûre</span>
          ) : (
            <span className="bg-warn-soft px-1.5 py-0.5 text-xs font-bold text-warn-ink">approximative</span>
          )}
        </span>
      ) : null}
      {!result.precise && result.missing.length ? (
        <span className="text-xs text-warn-ink">Pour une taille sûre, ajoutez : {result.missing.join(", ")}.</span>
      ) : null}
      <span className="text-xs text-subtle">{result.source}</span>
      {[...result.notes, ...(result.conflict ? [result.conflict] : [])].map((n) => (
        <span key={n} className="text-xs text-warn-ink">
          {n}
        </span>
      ))}
      <span className="flex flex-wrap items-center gap-2 pt-0.5">
        <label className="flex items-center gap-3 font-bold">
          Taille de l’annonce
          <input
            value={value}
            onChange={(e) => onChange(e.target.value)}
            placeholder="vide"
            aria-label={`Taille de ${designer({ numero: row.numero, titre: row.title })}`}
            className="w-44 font-normal"
          />
        </label>
        {offer ? (
          <Button type="button" className="rv-b" onClick={() => onChange(offer)}>
            Prendre {offer}
            {result.precise ? "" : " (approx.)"}
          </Button>
        ) : null}
        {auto ? <span className="text-xs text-subtle">mise toute seule, vous pouvez la changer</span> : null}
      </span>
    </div>
  );
}
