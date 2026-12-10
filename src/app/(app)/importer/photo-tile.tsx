"use client";

import { cn } from "@/components/ui/cn";
import type { PhotoView } from "@/lib/vision/types";

export const VIEW_LABEL: Partial<Record<PhotoView, string>> = {
  dos: "dos",
  porte: "porté",
  etiquette_marque: "étiquette marque",
  etiquette_taille: "étiquette taille",
  etiquette_composition: "composition",
  detail: "détail",
  defaut: "défaut",
  mesure: "mesure",
  hors_sujet: "hors sujet",
};

export interface TileAction {
  label: string;
  title: string;
  onClick: () => void;
  disabled?: boolean;
}

/** Vignette d'une photo, déplaçable, avec ses actions au survol. */
export function PhotoTile({
  photoId,
  url,
  name,
  time,
  view,
  main,
  warning,
  actions,
  onOpen,
  onRotate,
  selected,
  onSelect,
}: {
  /** Case à cocher pour agir sur plusieurs photos (déplacer, corbeille). */
  selected?: boolean;
  onSelect?: (additive: boolean) => void;
  photoId: string;
  url?: string;
  name: string;
  time?: string;
  view?: PhotoView;
  main?: boolean;
  warning?: string;
  actions: TileAction[];
  onOpen?: () => void;
  onRotate?: () => void;
}) {
  return (
    <li
      draggable
      onDragStart={(e) => {
        e.dataTransfer.setData("text/x-photo-id", photoId);
        e.dataTransfer.effectAllowed = "move";
      }}
      data-photo-id={photoId}
      className={cn("group relative flex flex-col overflow-hidden rounded-md border bg-sunken", selected ? "border-pin ring-2 ring-pin" : "border-line")}
    >
      <button type="button" onClick={onOpen} className="block aspect-[3/4] w-full cursor-zoom-in bg-placeholder p-0" title={name}>
        {url ? (
          // eslint-disable-next-line @next/next/no-img-element -- image locale (objet Blob), pas d'optimisation possible
          <img src={url} alt={name} className="size-full object-cover" draggable={false} />
        ) : (
          <span className="flex size-full items-center justify-center text-xs text-subtle">aperçu…</span>
        )}
      </button>
      {main ? (
        <span className="absolute top-1.5 left-1.5 rounded-sm bg-pin px-1.5 py-0.5 text-[11px] font-[550] text-white">principale</span>
      ) : null}
      {onRotate ? (
        <button
          type="button"
          title="Tourner d’un quart de tour"
          aria-label="Tourner d’un quart de tour"
          onClick={onRotate}
          className="absolute top-8 right-1.5 flex size-7 items-center justify-center rounded-sm border border-line-strong bg-surface/95 text-sm opacity-0 shadow-sm transition-opacity group-focus-within:opacity-100 group-hover:opacity-100 hover:bg-pin-soft"
        >
          ↻
        </button>
      ) : null}
      {view && VIEW_LABEL[view] ? (
        <span className="absolute top-1.5 right-1.5 rounded-sm bg-black/55 px-1.5 py-0.5 text-[11px] text-white">{VIEW_LABEL[view]}</span>
      ) : null}
      <div className="flex items-center gap-1 px-2 py-1.5 text-[11px]">
        {onSelect ? (
          <input
            type="checkbox"
            checked={!!selected}
            aria-label={`Sélectionner ${name}`}
            title="Sélectionner (Maj + clic pour une série)"
            onChange={() => undefined}
            onClick={(e) => onSelect(e.shiftKey)}
            className="size-3.5 shrink-0 accent-pin"
          />
        ) : null}
        <span className="truncate font-mono text-subtle">{name}</span>
        {time ? <span className="ml-auto shrink-0 text-subtle tabular-nums">{time}</span> : null}
      </div>
      {warning ? <span className="px-2 pb-1.5 text-[11px] text-warn-ink">{warning}</span> : null}
      <div
        className={cn(
          "absolute inset-x-1.5 bottom-9 flex flex-wrap justify-center gap-1 opacity-0 transition-opacity",
          "group-focus-within:opacity-100 group-hover:opacity-100",
        )}
      >
        {actions.map((a) => (
          <button
            key={a.title}
            type="button"
            title={a.title}
            aria-label={a.title}
            disabled={a.disabled}
            onClick={a.onClick}
            className="h-7 min-w-7 rounded-sm border border-line-strong bg-surface/95 px-1.5 text-xs font-[550] shadow-sm hover:bg-pin-soft disabled:opacity-40"
          >
            {a.label}
          </button>
        ))}
      </div>
    </li>
  );
}
