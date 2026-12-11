"use client";

import { AddPhotosButton } from "../add-photos-button";
import { plural } from "@/lib/text/plural";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { rotateBlob } from "@/lib/photos/decode";
import { createClient } from "@/lib/supabase/client";
import { Button, ButtonLink } from "@/components/ui/button";
import { cn } from "@/components/ui/cn";
import { IconImport } from "@/components/ui/icons";
import { attachPhotos, detachPhoto, savePhotoOrder, trashItemPhoto, undoTrashItemPhoto } from "../photo-actions";
import type { Json } from "@/lib/supabase/database.types";
import { autoRetouch, retouchPaths, saveRetouch } from "@/lib/photos/retouch-render";
import { PhotoRetouch } from "./photo-retouch";
import { retouchState } from "@/lib/photos/retouch";

export interface ItemPhoto {
  id: string;
  name: string;
  thumbUrl: string | null;
  displayUrl: string | null;
  thumbPath: string | null;
  displayPath: string | null;
  /** Original, jamais modifié (thumbUrl et displayUrl montrent la retouche s'il y en a une). */
  originalUrl: string | null;
  originalThumbUrl: string | null;
  retouch: Json | null;
}

/**
 * Tourne une photo déjà en ligne d'un quart de tour : l'original et, s'il y
 * en a une, sa version retouchée tournent ensemble.
 */
async function rotateStored(photo: ItemPhoto): Promise<{ error?: string }> {
  const supabase = createClient();
  const retouched = retouchState(photo.retouch) === "done" && photo.displayPath ? retouchPaths(photo.displayPath) : null;
  const jobs: [string | null, string | null, number][] = [
    [photo.displayPath, photo.originalUrl, 0.85],
    [photo.thumbPath, photo.originalThumbUrl, 0.8],
    ...(retouched
      ? ([
          [retouched.display, photo.displayUrl, 0.85],
          [retouched.thumb, photo.thumbUrl, 0.8],
        ] as [string, string | null, number][])
      : []),
  ];
  for (const [path, url, quality] of jobs) {
    if (!path || !url) continue;
    const source = await fetch(url).then((r) => (r.ok ? r.blob() : null));
    if (!source) return { error: "Photo introuvable, rechargez la page." };
    const rotated = await rotateBlob(source, 90, "image/webp", quality);
    const { error } = await supabase.storage.from("photos").upload(path, rotated, { upsert: true, contentType: "image/webp", cacheControl: "0" });
    if (error) return { error: "La photo tournée n’a pas pu être enregistrée." };
  }
  return {};
}

export interface LoosePhoto {
  id: string;
  name: string;
  thumbUrl: string | null;
  takenAt: string | null;
}

const timeFmt = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Paris" });

/** Photos de la fiche : ordre, photo principale, retrait, ajout depuis « à trier ». */
export function ItemPhotos({ itemId, photos, loose, retouchReady = true }: { itemId: string; photos: ItemPhoto[]; loose: LoosePhoto[]; retouchReady?: boolean }) {
  const [retouching, setRetouching] = useState<string | null>(null);
  const [bulk, setBulk] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [picking, setPicking] = useState(false);
  const [selected, setSelected] = useState<string[]>([]);
  const [preview, setPreview] = useState<string | null>(null);
  const [undo, setUndo] = useState<{ id: string; position: number } | null>(null);
  const router = useRouter();

  const act = (fn: () => Promise<{ error?: string }>) =>
    start(async () => {
      setError(null);
      const r = await fn();
      if (r.error) setError(r.error);
    });

  const move = (from: number, to: number) => {
    const ids = photos.map((p) => p.id);
    const [id] = ids.splice(from, 1);
    ids.splice(to, 0, id);
    act(() => savePhotoOrder(itemId, ids));
  };

  return (
    <div className={cn("flex flex-col gap-3", pending && "opacity-70")}>
      {photos.length === 0 ? (
        <p className="m-0 text-sm text-subtle">Aucune photo rattachée pour l’instant.</p>
      ) : (
        <ul className="m-0 grid list-none grid-cols-[repeat(auto-fill,minmax(120px,1fr))] gap-2.5 p-0">
          {photos.map((p, i) => (
            <li key={p.id} className="group relative overflow-hidden rounded-[10px] border border-line bg-placeholder">
              <button type="button" className="block aspect-[3/4] w-full cursor-zoom-in p-0" onClick={() => setPreview(p.displayUrl)} title={p.name}>
                {p.thumbUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element -- lien signé temporaire vers le stockage privé
                  <img src={p.thumbUrl} alt={p.name} className="size-full object-cover" />
                ) : null}
              </button>
              {i === 0 ? (
                <span className="absolute top-1.5 left-1.5 rounded-sm bg-pin px-1.5 py-0.5 text-[11px] font-[550] text-white">principale</span>
              ) : null}
              {retouchState(p.retouch) === "done" ? (
                <span title="Version retouchée : c’est elle qui part sur Vinted. L’original est gardé." className="absolute top-1.5 right-1.5 rounded-sm bg-surface/95 px-1.5 py-0.5 text-[11px] font-[550] text-ink">
                  retouchée
                </span>
              ) : null}
              <div className="absolute inset-x-1.5 bottom-1.5 flex justify-center gap-1 opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100">
                {[
                  { label: "←", title: "Avancer", disabled: i === 0, run: () => move(i, i - 1) },
                  { label: "★", title: "Photo principale", disabled: i === 0, run: () => move(i, 0) },
                  { label: "→", title: "Reculer", disabled: i === photos.length - 1, run: () => move(i, i + 1) },
                  {
                    label: "↻",
                    title: "Tourner d’un quart de tour",
                    run: () =>
                      act(async () => {
                        const r = await rotateStored(p);
                        if (!r.error) router.refresh();
                        return r;
                      }),
                  },
                  ...(retouchReady && p.displayPath ? [{ label: "✨", title: "Retoucher (lumière, cadrage…)", run: () => setRetouching(p.id) }] : []),
                  { label: "↩", title: "Retirer de l’article (retourne dans « à trier »)", run: () => act(() => detachPhoto(itemId, p.id)) },
                  {
                    label: "🗑",
                    title: "Jeter (corbeille, annulable)",
                    run: () =>
                      act(async () => {
                        const r = await trashItemPhoto(itemId, p.id);
                        if (!r.error) setUndo({ id: p.id, position: r.position ?? i });
                        return r;
                      }),
                  },
                ].map((a) => (
                  <button
                    key={a.title}
                    type="button"
                    title={a.title}
                    aria-label={a.title}
                    disabled={a.disabled || pending}
                    onClick={a.run}
                    className="h-7 min-w-7 rounded-sm border border-line-strong bg-surface/95 px-1 text-xs font-[550] hover:bg-pin-soft disabled:opacity-40"
                  >
                    {a.label}
                  </button>
                ))}
              </div>
            </li>
          ))}
        </ul>
      )}

      {undo ? (
        <div role="status" className="flex items-center gap-2 rounded-md border border-line bg-sunken px-2.5 py-2 text-sm">
          <span className="flex-1">Photo jetée (dans la corbeille).</span>
          <Button
            disabled={pending}
            onClick={() =>
              act(async () => {
                const r = await undoTrashItemPhoto(itemId, undo.id, undo.position);
                if (!r.error) setUndo(null);
                return r;
              })
            }
          >
            Annuler
          </Button>
          <button type="button" onClick={() => setUndo(null)} aria-label="Fermer" className="px-1 text-subtle hover:text-ink">
            ✕
          </button>
        </div>
      ) : null}

      <div className="flex flex-wrap items-center gap-2">
        <Button onClick={() => setPicking((v) => !v)} disabled={loose.length === 0}>
          {loose.length ? `Ajouter des photos à trier (${loose.length})` : "Aucune photo à trier"}
        </Button>
        {retouchReady && photos.some((p) => retouchState(p.retouch) !== "done" && p.displayPath) ? (
          <Button
            variant="ghost"
            disabled={bulk != null || pending}
            title="Retouche douce automatique de chaque photo pas encore retouchée. Les originaux sont gardés."
            onClick={async () => {
              setError(null);
              const todo = photos.filter((p) => retouchState(p.retouch) !== "done" && p.displayPath && p.originalUrl);
              const supabase = createClient();
              try {
                for (const [i, p] of todo.entries()) {
                  setBulk(`Retouche ${i + 1} sur ${todo.length}…`);
                  const blob = await fetch(p.originalUrl!).then((r) => (r.ok ? r.blob() : Promise.reject(new Error("Photo introuvable, rechargez la page."))));
                  const done = await autoRetouch(blob);
                  const r = await saveRetouch(supabase, { id: p.id, displayPath: p.displayPath! }, done, done.settings);
                  if (r.error) throw new Error(r.error);
                }
              } catch (e) {
                setError(e instanceof Error ? e.message : "Retouche interrompue.");
              } finally {
                setBulk(null);
                router.refresh();
              }
            }}
          >
            ✨ {bulk ?? "Retoucher toutes les photos"}
          </Button>
        ) : null}
        <AddPhotosButton itemId={itemId} onDone={() => router.refresh()} />
        <ButtonLink href="/importer">
          <IconImport size={16} />
          Importer une séance
        </ButtonLink>
        {error ? <span role="alert" className="text-sm text-warn-ink">{error}</span> : null}
      </div>

      {picking && loose.length > 0 ? (
        <div className="rounded-md border border-line bg-sunken p-3">
          <p className="m-0 mb-2 text-sm text-muted">Cochez les photos de cet article, puis « Ajouter ».</p>
          <ul className="m-0 grid list-none grid-cols-[repeat(auto-fill,minmax(96px,1fr))] gap-2 p-0">
            {loose.map((p) => {
              const on = selected.includes(p.id);
              return (
                <li key={p.id}>
                  <button
                    type="button"
                    aria-pressed={on}
                    onClick={() => setSelected((s) => (on ? s.filter((x) => x !== p.id) : [...s, p.id]))}
                    className={cn("block w-full overflow-hidden rounded-md border-2 bg-placeholder p-0", on ? "border-pin" : "border-transparent")}
                    title={p.name}
                  >
                    {p.thumbUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element -- lien signé temporaire
                      <img src={p.thumbUrl} alt={p.name} className="aspect-[3/4] w-full object-cover" />
                    ) : null}
                    <span className="block truncate px-1 py-0.5 text-[11px] text-subtle">{p.takenAt ? timeFmt.format(new Date(p.takenAt)) : p.name}</span>
                  </button>
                </li>
              );
            })}
          </ul>
          <div className="mt-3 flex gap-2">
            <Button
              variant="primary"
              disabled={selected.length === 0 || pending}
              onClick={() =>
                act(async () => {
                  const r = await attachPhotos(itemId, selected);
                  if (!r.error) {
                    setSelected([]);
                    setPicking(false);
                  }
                  return r;
                })
              }
            >
              {selected.length ? `Ajouter ${plural(selected.length, "photo(s)")}` : "Ajouter les photos"}
            </Button>
            <Button variant="ghost" onClick={() => setPicking(false)}>
              Fermer
            </Button>
          </div>
        </div>
      ) : null}

      {!retouchReady && photos.length > 0 ? (
        <p className="m-0 text-xs text-subtle">La retouche des photos sera disponible dès que la base aura reçu sa petite mise à jour (ajout-retouche.sql).</p>
      ) : null}

      {retouching
        ? (() => {
            const current = photos.find((p) => p.id === retouching);
            if (!current) return null;
            const asRetouchable = (p: ItemPhoto) => ({ id: p.id, name: p.name, displayPath: p.displayPath, originalUrl: p.originalUrl, retouch: p.retouch });
            return (
              <PhotoRetouch
                photo={asRetouchable(current)}
                others={photos.filter((p) => p.id !== current.id && p.displayPath).map(asRetouchable)}
                onClose={() => setRetouching(null)}
                onSaved={() => {
                  setRetouching(null);
                  router.refresh();
                }}
              />
            );
          })()
        : null}

      {preview ? (
        <div role="dialog" aria-label="Aperçu" className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-6" onClick={() => setPreview(null)}>
          {/* eslint-disable-next-line @next/next/no-img-element -- lien signé temporaire */}
          <img src={preview} alt="" className="max-h-full max-w-full rounded-md object-contain" />
        </div>
      ) : null}
    </div>
  );
}
