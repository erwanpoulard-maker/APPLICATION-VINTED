"use client";

import { useState } from "react";
import { allCategories, chainOf, childrenOf, resolveCategory } from "@/lib/catalog/vinted";

const INPUT =
  "h-[38px] rounded-md border border-line-strong bg-surface px-3 text-sm text-ink outline-none transition-[border-color,box-shadow] focus:border-pin focus:shadow-[0_0_0_3px_rgb(14_107_79/0.15)]";

/** Rayons, en gros boutons : c'est le premier choix (tailles femme, homme ou enfant). */
const AUDIENCES = [
  { key: "f", label: "Femme" },
  { key: "h", label: "Homme" },
  { key: "e", label: "Enfant" },
];

/** Catégories finales, pour la recherche rapide (« jean slim », « maillot »…). */
const SEARCHABLE = allCategories()
  .filter((c) => c.isLeaf)
  .map((c) => ({ key: c.key, path: c.path }));

/**
 * Choix de la catégorie Vinted : Femme / Homme / Enfant, puis un menu par
 * niveau tant qu'il y a des sous-catégories. Une recherche permet d'aller
 * directement à « Hommes > Vêtements > Jeans > Jeans slim ».
 */
export function CategoryPicker({
  value,
  onChange,
  id = "categories-vinted",
  compact = false,
}: {
  /** Clé de la catégorie choisie (null = rien). */
  value: string | null;
  onChange: (key: string | null) => void;
  /** Identifiant de la liste de recherche (unique sur la page). */
  id?: string;
  compact?: boolean;
}) {
  const chain = chainOf(value);
  const [search, setSearch] = useState("");
  const category = resolveCategory(value);
  const set = (next: string[]) => onChange(next.at(-1) ?? null);

  const levels: { parent: string; value: string }[] = [];
  for (let i = 1; i <= chain.length; i++) {
    const parent = chain[i - 1];
    if (childrenOf(parent).length === 0) break;
    levels.push({ parent, value: chain[i] ?? "" });
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <div role="radiogroup" aria-label="Rayon" className="flex overflow-hidden rounded-md border border-line-strong">
          {AUDIENCES.map((a) => {
            const on = chain[0] === a.key;
            return (
              <button
                key={a.key}
                type="button"
                role="radio"
                aria-checked={on}
                onClick={() => {
                  if (!on) set([a.key, ...(childrenOf(a.key).length === 1 ? [childrenOf(a.key)[0].key] : [])]);
                }}
                className={`h-[38px] border-r border-line-strong px-4 text-sm font-[550] last:border-r-0 ${on ? "bg-ink text-white" : "bg-surface text-muted hover:bg-sunken"}`}
              >
                {a.label}
              </button>
            );
          })}
        </div>
        <input
          list={id}
          value={search}
          onChange={(e) => {
            const v = e.target.value;
            const hit = SEARCHABLE.find((c) => c.path === v);
            if (hit) {
              set(chainOf(hit.key));
              setSearch("");
            } else setSearch(v);
          }}
          placeholder="ou cherchez : jean slim, maillot…"
          aria-label="Chercher une catégorie"
          className={`${INPUT} ${compact ? "w-[200px]" : "w-[240px]"}`}
        />
        <datalist id={id}>
          {SEARCHABLE.map((c) => (
            <option key={c.key} value={c.path} />
          ))}
        </datalist>
      </div>
      {levels.length ? (
        <div className="flex flex-wrap gap-2">
          {levels.map((lvl, idx) => (
            <select
              key={lvl.parent}
              aria-label={`Catégorie niveau ${idx + 2}`}
              value={lvl.value}
              onChange={(e) => {
                const next = chain.slice(0, idx + 1);
                if (e.target.value) next.push(e.target.value);
                set(next);
              }}
              className={`${INPUT} w-auto min-w-[170px]`}
            >
              <option value="">Choisir…</option>
              {childrenOf(lvl.parent).map((c) => (
                <option key={c.key} value={c.key}>
                  {c.label}
                </option>
              ))}
            </select>
          ))}
        </div>
      ) : null}
      {category ? (
        <span className={`text-xs ${category.isLeaf ? "text-pin-ink" : "text-warn-ink"}`}>
          {category.path}
          {category.isLeaf ? "" : " · précisez si possible"}
        </span>
      ) : null}
    </div>
  );
}
