"use client";

import type { EditableGroup } from "@/lib/photos/group-edit";

export interface ItemChoice {
  id: string;
  code: string;
  numero?: string | null;
  title: string | null;
}

/** « N° A12, Jean Levi's 501 » : de quoi reconnaître l'article dans une liste. */
export const direArticle = (a: Pick<ItemChoice, "numero" | "title">): string => [a.numero && `N° ${a.numero}`, a.title ?? "sans titre"].filter(Boolean).join(", ");

export const NEW_ITEM = "__nouveau__";

/**
 * Article visé par chaque vêtement : choix fait sur la carte du vêtement, sinon
 * les articles saisis avant la séance dans l'ordre, sinon un nouvel article.
 */
export function targetsFor(groups: EditableGroup[], awaiting: ItemChoice[]): Record<string, string> {
  const out: Record<string, string> = {};
  let next = 0;
  const taken = new Set(groups.map((g) => g.targetItemId).filter((t): t is string => !!t));
  for (const g of groups) {
    if (g.targetItemId !== undefined) {
      out[g.key] = g.targetItemId ?? NEW_ITEM;
      continue;
    }
    while (next < awaiting.length && taken.has(awaiting[next].id)) next++;
    out[g.key] = awaiting[next]?.id ?? NEW_ITEM;
    next++;
  }
  return out;
}

/** Liste déroulante « Nouvel article / article saisi sans photo / article déjà enregistré ». */
export function TargetSelect({
  value,
  onChange,
  awaiting,
  existing,
  label,
  disabled,
  className,
}: {
  value: string;
  onChange: (value: string) => void;
  awaiting: ItemChoice[];
  existing: ItemChoice[];
  label: string;
  disabled?: boolean;
  className?: string;
}) {
  const awaitingIds = new Set(awaiting.map((a) => a.id));
  return (
    <select
      aria-label={label}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      disabled={disabled}
      className={className ?? "max-w-[300px]"}
    >
      <option value={NEW_ITEM}>Nouvel article</option>
      {awaiting.length ? (
        <optgroup label="Saisis avant la séance (sans photo)">
          {awaiting.map((a) => (
            <option key={a.id} value={a.id}>
              {direArticle(a)}
            </option>
          ))}
        </optgroup>
      ) : null}
      {existing.length ? (
        <optgroup label="Déjà enregistrés : ajouter ces photos">
          {existing
            .filter((e) => !awaitingIds.has(e.id))
            .map((e) => (
              <option key={e.id} value={e.id}>
                {direArticle(e)}
              </option>
            ))}
        </optgroup>
      ) : null}
    </select>
  );
}
