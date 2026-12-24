"use client";

import type { ReactNode } from "react";
import { cn } from "@/components/ui/cn";
import { Trait } from "@/components/ui/icons";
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
  label: ReactNode;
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
      className={cn("group relative flex flex-col overflow-hidden bg-sunken", selected && "outline-4 outline-pin")}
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
        <span className="absolute top-0 left-0 bg-pin px-2 py-1 text-xs font-bold text-white">Principale</span>
      ) : null}
      {onRotate ? (
        <button
          type="button"
          title="Tourner d’un quart de tour"
          aria-label="Tourner d’un quart de tour"
          onClick={onRotate}
          className="absolute top-8 right-1.5 flex size-9 items-center justify-center bg-white text-ink opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100 hover:bg-ink hover:text-white"
        >
          <Trait name="tourner" size={18} />
        </button>
      ) : null}
      {view && VIEW_LABEL[view] ? (
        <span className="absolute top-0 right-0 bg-ink px-2 py-1 text-xs text-white">{VIEW_LABEL[view]}</span>
      ) : null}
      <div className="flex items-center gap-1 px-2 py-1.5 text-xs">
        {onSelect ? (
          <input
            type="checkbox"
            checked={!!selected}
            aria-label={`Sélectionner ${name}`}
            title="Sélectionner (Maj + clic pour une série)"
            onChange={() => undefined}
            onClick={(e) => onSelect(e.shiftKey)}
            className="size-5 shrink-0"
          />
        ) : null}
        <span className="truncate text-subtle max-sm:hidden">{name}</span>
        {time ? <span className="ml-auto shrink-0 text-subtle tabular-nums">{time}</span> : null}
      </div>
      {warning ? <span className="px-2 pb-1.5 text-xs text-warn-ink">{warning}</span> : null}
      <div
        className={cn(
          "absolute inset-x-1.5 bottom-11 flex flex-wrap justify-center gap-1 opacity-0 transition-opacity",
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
            className="flex h-9 min-w-9 items-center justify-center bg-white px-2 text-sm font-bold text-ink hover:bg-ink hover:text-white disabled:pointer-events-none disabled:opacity-40"
          >
            {a.label}
          </button>
        ))}
      </div>
    </li>
  );
}
