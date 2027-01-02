"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { cn } from "@/components/ui/cn";
import { Trait } from "@/components/ui/icons";
import { savePhotoOrder, trashItemPhoto, undoTrashItemPhoto } from "../photo-actions";
import { AddPhotosButton } from "../add-photos-button";
import { EnvoyerPhotos } from "../envoyer-photos";
import { isMannequin } from "@/lib/photos/retouch";
import { rotateStoredPhoto, type StoredPhoto } from "@/lib/photos/rotate-stored";

interface Photo extends Partial<StoredPhoto> {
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
  photos: incoming,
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
  const [envoi, setEnvoi] = useState(false);
  // Ordre affiché tout de suite après un déplacement, en attendant la réponse du serveur.
  const [order, setOrder] = useState<string[] | null>(null);
  const [dragFrom, setDragFrom] = useState<number | null>(null);
  const [dragOver, setDragOver] = useState<number | null>(null);
  // Quand la page reçoit le nouvel ordre du serveur, il remplace l'ordre provisoire.
  const incomingKey = incoming.map((p) => p.id).join(",");
  const [seenKey, setSeenKey] = useState(incomingKey);
  if (seenKey !== incomingKey) {
    setSeenKey(incomingKey);
    setOrder(null);
  }
  // Photo tournée : on l'affiche tout de suite depuis le fichier tourné, en attendant les nouveaux liens.
  const [turned, setTurned] = useState<Record<string, { from: string | null; display?: string; thumb?: string }>>({});
  const withTurns = incoming.map((p) => {
    const t = turned[p.id];
    if (!t || t.from !== p.displayUrl) return p;
    return { ...p, displayUrl: t.display ?? p.displayUrl, thumbUrl: t.thumb ?? p.thumbUrl };
  });
  const photos =
    order && order.length === incoming.length && order.every((id) => incoming.some((p) => p.id === id))
      ? order.map((id) => withTurns.find((p) => p.id === id)!)
      : withTurns;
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

  /** Déplace la photo n° `from` à la place `to` (0 = principale) ; la photo affichée suit. */
  const moveTo = (from: number, to: number) => {
    if (!itemId || from === to || to < 0 || to >= photos.length) return;
    const ids = photos.map((p) => p.id);
    const [id] = ids.splice(from, 1);
    ids.splice(to, 0, id);
    setOrder(ids);
    setCurrent(to);
    run(() => savePhotoOrder(itemId, ids));
  };

  const canTurn = !!itemId && !!shown?.displayPath;
  const turn = (deg: 90 | 270) => {
    if (!shown || !canTurn) return;
    const original = incoming.find((p) => p.id === shown.id);
    if (!original) return;
    // Les liens pointent toujours vers les fichiers enregistrés, relus sans cache : des quarts de tour en série s'enchaînent.
    start(async () => {
      setError(null);
      const r = await rotateStoredPhoto(
        {
          displayPath: original.displayPath ?? null,
          thumbPath: original.thumbPath ?? null,
          originalUrl: original.originalUrl ?? null,
          originalThumbUrl: original.originalThumbUrl ?? null,
          displayUrl: original.displayUrl,
          thumbUrl: original.thumbUrl,
          retouch: original.retouch ?? null,
        },
        deg,
      );
      if (r.error) return setError(r.error);
      setTurned((prev) => ({
        ...prev,
        [original.id]: {
          from: original.displayUrl,
          display: r.display ? URL.createObjectURL(r.display) : prev[original.id]?.display,
          thumb: r.thumb ? URL.createObjectURL(r.thumb) : prev[original.id]?.thumb,
        },
      }));
      onChange?.();
    });
  };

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
      <div role="status" className="flex items-center gap-2 border border-line bg-sunken px-2.5 py-2 text-sm">
        {undo.thumbUrl ? (
          // eslint-disable-next-line @next/next/no-img-element -- lien signé temporaire
          <img src={undo.thumbUrl} alt="" className="size-8 object-cover" />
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
          className="rv-lien"
        >
          Annuler
        </button>
      </div>
    ) : null;

  if (!shown)
    return (
      <div className="flex flex-col gap-2">
        {undoBar}
        <div className="flex aspect-[4/3] items-center justify-center bg-placeholder text-sm text-subtle">Pas encore de photo</div>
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
            className={cn("w-full bg-sunken object-contain", "max-h-[40dvh]", tall ? "md:max-h-[min(62vh,calc(100dvh-300px))]" : "md:max-h-[52vh]")}
          />
        </button>
        {itemId && index === 0 ? (
          <span className="pointer-events-none absolute top-2 left-2 bg-pin px-2.5 py-1 text-xs font-bold text-white">principale</span>
        ) : null}
      </div>
      {itemId && photos.length > 1 ? (
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={pending || index === 0}
            onClick={() => moveTo(index, index - 1)}
            title="Avancer d’une place"
            className="rv-outil"
          >
            <Trait name="gauche" /> Avancer
          </button>
          <button
            type="button"
            disabled={pending || index === photos.length - 1}
            onClick={() => moveTo(index, index + 1)}
            title="Reculer d’une place"
            className="rv-outil"
          >
            Reculer <Trait name="droite" />
          </button>
          <label className="flex items-center gap-1.5 text-sm text-muted">
            Position
            <select
              value={index}
              disabled={pending}
              onChange={(e) => moveTo(index, Number(e.target.value))}
              className="font-bold"
            >
              {photos.map((p, i) => (
                <option key={p.id} value={i}>
                  {i + 1}
                  {i === 0 ? " (principale)" : ""}
                </option>
              ))}
            </select>
          </label>
        </div>
      ) : null}
      {itemId ? (
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={pending || index === 0 || isMannequin(shown.retouch)}
            onClick={() => moveTo(index, 0)}
            className="rv-outil"
          >
            <Trait name="etoile" /> {index === 0 ? "Photo principale" : "En faire la photo principale"}
          </button>
          {canTurn && !isMannequin(shown.retouch) ? (
            <>
              <button
                type="button"
                disabled={pending}
                onClick={() => turn(270)}
                title="Tourner d’un quart de tour vers la gauche"
                className="rv-outil"
              >
                <Trait name="tourner" className="-scale-x-100" /> Tourner
              </button>
              <button
                type="button"
                disabled={pending}
                onClick={() => turn(90)}
                title="Tourner d’un quart de tour vers la droite"
                className="rv-outil"
              >
                Tourner <Trait name="tourner" />
              </button>
            </>
          ) : null}
          <button
            type="button"
            disabled={pending}
            onClick={trash}
            title="La photo part à la corbeille : vous pouvez annuler juste après."
            className="rv-outil"
          >
            <Trait name="corbeille" /> Jeter
          </button>
          {isMannequin(shown.retouch) ? (
            <span className="text-sm text-subtle">Image créée par IA, pour cet article seulement</span>
          ) : (
            <button type="button" disabled={pending} onClick={() => setEnvoi(true)} className="rv-outil">
              <Trait name="deplacer" /> Envoyer vers un autre article
            </button>
          )}
          <AddPhotosButton itemId={itemId} onDone={onChange} />
          <span className="ml-auto text-xs text-subtle tabular-nums">
            {index + 1} / {photos.length}
          </span>
        </div>
      ) : null}
      {envoi && itemId && !isMannequin(shown.retouch) ? <EnvoyerPhotos itemId={itemId} photos={photos.filter((p) => !isMannequin(p.retouch))} cochee={shown.id} fermer={() => setEnvoi(false)} fait={onChange} /> : null}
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
        <>
          <ul className="m-0 flex list-none flex-wrap gap-1.5 p-0">
            {photos.map((p, i) => (
              <li
                key={p.id}
                className="relative shrink-0"
                draggable={!!itemId && !pending}
                onDragStart={(e) => {
                  setDragFrom(i);
                  e.dataTransfer.effectAllowed = "move";
                }}
                onDragOver={(e) => {
                  if (dragFrom == null) return;
                  e.preventDefault();
                  setDragOver(i);
                }}
                onDragLeave={() => setDragOver((o) => (o === i ? null : o))}
                onDrop={(e) => {
                  e.preventDefault();
                  if (dragFrom != null) moveTo(dragFrom, i);
                  setDragFrom(null);
                  setDragOver(null);
                }}
                onDragEnd={() => {
                  setDragFrom(null);
                  setDragOver(null);
                }}
              >
                <button
                  type="button"
                  onClick={() => setCurrent(i)}
                  aria-label={`Photo ${i + 1}${i === 0 ? " (principale)" : ""}`}
                  className={cn(
                    "block size-14 overflow-hidden border-2 p-0",
                    i === index ? "border-pin" : "border-transparent",
                    dragOver === i && dragFrom !== i && "ring-2 ring-pin ring-offset-1",
                    dragFrom === i && "opacity-40",
                    itemId && "cursor-grab",
                  )}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element -- lien signé temporaire */}
                  <img src={p.thumbUrl ?? ""} alt="" draggable={false} className="size-full object-cover" />
                </button>
                {itemId ? (
                  <span className="pointer-events-none absolute right-0.5 bottom-0.5 bg-ink/75 px-1 text-xs font-bold text-white tabular-nums">{i + 1}</span>
                ) : null}
              </li>
            ))}
          </ul>
          {itemId ? <p className="m-0 text-xs text-subtle">Glissez une vignette pour changer l’ordre : c’est l’ordre des photos sur Vinted, la n° 1 est la principale.</p> : null}
        </>
      ) : null}
    </div>
  );
}
