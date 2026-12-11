"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { cn } from "@/components/ui/cn";
import { makeMainPhoto, trashItemPhoto, undoTrashItemPhoto } from "../photo-actions";
import { AddPhotosButton } from "../add-photos-button";

interface Photo {
  id: string;
  name: string | null;
  thumbUrl: string | null;
  displayUrl: string | null;
}

/**
 * Grande photo + vignettes cliquables ; un clic sur la grande photo l'affiche en plein écran.
 * Avec `itemId`, on peut aussi jeter la photo affichée (corbeille, annulable) ou en faire la principale.
 */
export function PanelPhotos({
  photos,
  tall = false,
  itemId,
  onChange,
}: {
  photos: Photo[];
  tall?: boolean;
  itemId?: string;
  /** Appelé après chaque changement (pour recharger une liste qui n'est pas rafraîchie par la page). */
  onChange?: () => void;
}) {
  const [current, setCurrent] = useState(0);
  const [zoom, setZoom] = useState(false);
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [undo, setUndo] = useState<{ id: string; position: number; thumbUrl: string | null } | null>(null);
  const undoTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (!zoom) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setZoom(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [zoom]);
  useEffect(() => () => {
    if (undoTimer.current) clearTimeout(undoTimer.current);
  }, []);

  const run = (fn: () => Promise<{ error?: string }>, after?: () => void) =>
    start(async () => {
      setError(null);
      const r = await fn();
      if (r.error) setError(r.error);
      else {
        after?.();
        onChange?.();
      }
    });

  const index = Math.min(current, photos.length - 1);
  const shown = photos[index];

  const trash = () => {
    if (!itemId || !shown) return;
    const photo = shown;
    start(async () => {
      setError(null);
      const r = await trashItemPhoto(itemId, photo.id);
      if (r.error) return setError(r.error);
      setCurrent((c) => Math.max(0, Math.min(c, photos.length - 2)));
      setUndo({ id: photo.id, position: r.position ?? 0, thumbUrl: photo.thumbUrl });
      if (undoTimer.current) clearTimeout(undoTimer.current);
      undoTimer.current = setTimeout(() => setUndo(null), 12_000);
      onChange?.();
    });
  };

  const undoBar =
    itemId && undo ? (
      <div role="status" className="flex items-center gap-2 rounded-md border border-line bg-sunken px-2.5 py-2 text-sm">
        {undo.thumbUrl ? (
          // eslint-disable-next-line @next/next/no-img-element -- lien signé temporaire
          <img src={undo.thumbUrl} alt="" className="size-8 rounded-sm object-cover" />
        ) : null}
        <span className="flex-1">Photo jetée (dans la corbeille).</span>
        <button
          type="button"
          disabled={pending}
          onClick={() => {
            const u = undo;
            run(() => undoTrashItemPhoto(itemId, u.id, u.position), () => {
              setUndo(null);
              setCurrent(u.position);
            });
          }}
          className="rounded-sm border border-line-strong bg-surface px-2.5 py-1 text-[13px] font-[550] hover:bg-pin-soft"
        >
          Annuler
        </button>
      </div>
    ) : null;

  if (!shown)
    return (
      <div className="flex flex-col gap-2">
        {undoBar}
        <div className="flex aspect-[4/3] items-center justify-center rounded-md bg-placeholder text-sm text-subtle">Pas encore de photo</div>
        {itemId ? <AddPhotosButton itemId={itemId} onDone={onChange} /> : null}
      </div>
    );

  return (
    <div className={cn("flex flex-col gap-2", pending && "opacity-70")}>
      <div className="relative">
        <button type="button" onClick={() => setZoom(true)} title="Agrandir" className="block w-full cursor-zoom-in border-0 bg-transparent p-0">
          {/* eslint-disable-next-line @next/next/no-img-element -- lien signé temporaire vers le stockage privé */}
          <img
            src={shown.displayUrl ?? shown.thumbUrl ?? ""}
            alt={shown.name ?? ""}
            className={cn("w-full rounded-md bg-sunken object-contain", "max-h-[40dvh]", tall ? "md:max-h-[62vh]" : "md:max-h-[52vh]")}
          />
        </button>
        {itemId && index === 0 ? (
          <span className="pointer-events-none absolute top-2 left-2 rounded-sm bg-pin px-1.5 py-0.5 text-[11px] font-[550] text-white">principale</span>
        ) : null}
      </div>
      {itemId ? (
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={pending || index === 0}
            onClick={() => run(() => makeMainPhoto(itemId, shown.id), () => setCurrent(0))}
            className="h-9 rounded-md border border-line-strong bg-surface px-3 text-[13px] font-[550] hover:bg-pin-soft disabled:opacity-40"
          >
            ★ {index === 0 ? "Photo principale" : "En faire la photo principale"}
          </button>
          <button
            type="button"
            disabled={pending}
            onClick={trash}
            title="La photo part à la corbeille : vous pouvez annuler juste après."
            className="h-9 rounded-md border border-line-strong bg-surface px-3 text-[13px] font-[550] hover:border-warn-line hover:bg-warn-soft"
          >
            🗑 Jeter cette photo
          </button>
          <AddPhotosButton itemId={itemId} onDone={onChange} />
          <span className="ml-auto text-xs text-subtle tabular-nums">
            {index + 1} / {photos.length}
          </span>
        </div>
      ) : null}
      {undoBar}
      {error ? <p role="alert" className="m-0 text-sm text-warn-ink">{error}</p> : null}
      {zoom ? (
        <button
          type="button"
          onClick={() => setZoom(false)}
          aria-label="Fermer la photo agrandie"
          className="fixed inset-0 z-50 flex cursor-zoom-out items-center justify-center border-0 bg-black/85 p-4"
        >
          {/* eslint-disable-next-line @next/next/no-img-element -- lien signé temporaire */}
          <img src={shown.displayUrl ?? shown.thumbUrl ?? ""} alt={shown.name ?? ""} className="max-h-full max-w-full object-contain" />
        </button>
      ) : null}
      {photos.length > 1 ? (
        <ul className="m-0 flex list-none flex-wrap gap-1.5 p-0">
          {photos.map((p, i) => (
            <li key={p.id} className="shrink-0">
              <button
                type="button"
                onClick={() => setCurrent(i)}
                aria-label={`Photo ${i + 1}${i === 0 ? " (principale)" : ""}`}
                className={cn("block size-14 overflow-hidden rounded-sm border-2 p-0", i === index ? "border-pin" : "border-transparent")}
              >
                {/* eslint-disable-next-line @next/next/no-img-element -- lien signé temporaire */}
                <img src={p.thumbUrl ?? ""} alt="" className="size-full object-cover" />
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
