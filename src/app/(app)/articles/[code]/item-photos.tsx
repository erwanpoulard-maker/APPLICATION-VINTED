"use client";

import { AddPhotosButton } from "../add-photos-button";
import { plural } from "@/lib/text/plural";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { rotateStoredPhoto } from "@/lib/photos/rotate-stored";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { cn } from "@/components/ui/cn";
import { Trait } from "@/components/ui/icons";
import { EnvoyerPhotos } from "../envoyer-photos";
import { jeterEnsemble } from "../jeter-ensemble";
import { attachPhotos, detachPhoto, savePhotoOrder, trashItemPhoto, undoTrashItemPhoto } from "../photo-actions";
import type { Json } from "@/lib/supabase/database.types";
import { autoRetouch, saveRetouch } from "@/lib/photos/retouch-render";
import { PhotoRetouch } from "./photo-retouch";
import { hasGeminiBackground, isMannequin, retouchState } from "@/lib/photos/retouch";
import { GeminiBackground } from "./gemini-background";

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

export interface LoosePhoto {
  id: string;
  name: string;
  thumbUrl: string | null;
  takenAt: string | null;
}

const timeFmt = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Paris" });

/** Photos de la fiche : on touche une photo, ses actions s'affichent dessous en toutes lettres. Ordre, photo principale, retrait, ajout depuis « à trier ». */
export function ItemPhotos({ itemId, photos, loose, retouchReady = true }: { itemId: string; photos: ItemPhoto[]; loose: LoosePhoto[]; retouchReady?: boolean }) {
  const [retouching, setRetouching] = useState<string | null>(null);
  const [background, setBackground] = useState(false);
  const [bulk, setBulk] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [picking, setPicking] = useState(false);
  const [selected, setSelected] = useState<string[]>([]);
  const [choisie, setChoisie] = useState<string | null>(null);
  const [envoi, setEnvoi] = useState(false);
  const [preview, setPreview] = useState<string | null>(null);
  const [undo, setUndo] = useState<{ id: string; position: number } | null>(null);
  /** null : on touche une photo à la fois. Sinon, les photos cochées pour être jetées ensemble. */
  const [cochees, setCochees] = useState<string[] | null>(null);
  const router = useRouter();
  const estCochee = (id: string) => cochees?.includes(id) ?? false;
  const aJeter = photos.filter((p) => estCochee(p.id)).map((p) => p.id);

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

  const active = photos.find((p) => p.id === choisie);
  const tourner = (p: ItemPhoto, deg: 90 | 270) =>
    act(async () => {
      const r = await rotateStoredPhoto(p, deg);
      if (!r.error) router.refresh();
      return r;
    });
  const actions = (p: ItemPhoto, i: number): { label: string; title?: string; run: () => void }[] => [
    { label: "Agrandir", run: () => setPreview(p.displayUrl) },
    ...(i > 0 && !isMannequin(p.retouch) ? [{ label: "Mettre en premier", title: "C’est elle qui fait cliquer sur l’annonce", run: () => move(i, 0) }] : []),
    ...(i > 1 ? [{ label: "Avancer", run: () => move(i, i - 1) }] : []),
    ...(i < photos.length - 1 ? [{ label: "Reculer", run: () => move(i, i + 1) }] : []),
    ...(isMannequin(p.retouch)
      ? []
      : [
          { label: "Tourner à gauche", run: () => tourner(p, 270) },
          { label: "Tourner à droite", run: () => tourner(p, 90) },
        ]),
    ...(retouchReady && p.displayPath && !isMannequin(p.retouch) ? [{ label: "Retoucher", title: "Lumière, couleur, cadrage", run: () => setRetouching(p.id) }] : []),
    ...(isMannequin(p.retouch)
      ? []
      : [
          { label: "Envoyer vers un autre article", run: () => setEnvoi(true) },
          { label: "Retirer de l’article", title: "Elle retourne dans les photos à trier", run: () => act(() => detachPhoto(itemId, p.id)) },
        ]),
    {
      label: "Jeter",
      title: "Corbeille, annulable",
      run: () =>
        act(async () => {
          const r = await trashItemPhoto(itemId, p.id);
          if (!r.error) setUndo({ id: p.id, position: r.position ?? i });
          return r;
        }),
    },
  ];

  return (
    <div className={cn("flex flex-col gap-3", pending && "opacity-70")}>
      {photos.length === 0 ? (
        <p className="m-0 text-sm text-subtle">Aucune photo rattachée pour l’instant.</p>
      ) : (
        <ul className="m-0 grid list-none grid-cols-[repeat(auto-fill,minmax(92px,1fr))] gap-2 p-0">
          {photos.map((p, i) => (
            <li key={p.id}>
              <button
                type="button"
                aria-pressed={cochees ? estCochee(p.id) : p.id === choisie}
                aria-label={`Photo ${i + 1}${i === 0 ? ", principale" : ""}`}
                className={cn("block aspect-[3/4] w-full bg-placeholder p-0", (cochees ? estCochee(p.id) : p.id === choisie) && "outline-4 -outline-offset-4 outline-pin")}
                onClick={() =>
                  cochees ? setCochees(estCochee(p.id) ? cochees.filter((id) => id !== p.id) : [...cochees, p.id]) : setChoisie(p.id === choisie ? null : p.id)
                }
                onDoubleClick={() => !cochees && setPreview(p.displayUrl)}
              >
                {p.thumbUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element -- lien signé temporaire vers le stockage privé
                  <img src={p.thumbUrl} alt="" className="size-full object-cover" />
                ) : null}
              </button>
              <span className="mt-1 block truncate text-xs">
                {[i === 0 ? "Principale" : null, isMannequin(p.retouch) ? "image IA" : null, retouchState(p.retouch) === "done" ? (hasGeminiBackground(p.retouch) ? "fond Gemini" : "retouchée") : null].filter(Boolean).join(", ") || <>&nbsp;</>}
              </span>
            </li>
          ))}
        </ul>
      )}

      {cochees ? (
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 bg-sunken px-4 py-3 text-sm">
          <Button
            variant="primary"
            disabled={pending || !aJeter.length}
            onClick={() =>
              act(async () => {
                const r = await jeterEnsemble(itemId, aJeter);
                if (!r.error) setCochees(null);
                return r;
              })
            }
          >
            {aJeter.length ? `Jeter ${plural(aJeter.length, "photo(s)")}` : "Touchez les photos à jeter"}
          </Button>
          <button type="button" className="rv-lien" disabled={pending} onClick={() => setCochees(null)}>
            Annuler
          </button>
        </div>
      ) : active ? (
        <div className="flex flex-wrap items-center gap-x-5 gap-y-1 bg-sunken px-4 py-3 text-sm">
          {actions(active, photos.indexOf(active)).map((a) => (
            <button key={a.label} type="button" title={a.title} disabled={pending} onClick={a.run} className="rv-lien disabled:opacity-40">
              {a.label}
            </button>
          ))}
        </div>
      ) : photos.length ? (
        <p className="m-0 text-sm text-subtle">Touchez une photo pour la tourner, la retoucher ou l’envoyer vers un autre article.</p>
      ) : null}

      {envoi && active && !cochees && !isMannequin(active.retouch) ? <EnvoyerPhotos itemId={itemId} photos={photos.filter((p) => !isMannequin(p.retouch))} cochee={active.id} fermer={() => setEnvoi(false)} /> : null}

      {undo ? (
        <div role="status" className="flex items-center gap-3 bg-sunken px-4 py-3">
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
            <Trait name="fermer" size={18} />
          </button>
        </div>
      ) : null}

      <div className="flex flex-wrap items-center gap-2">
        <AddPhotosButton itemId={itemId} onDone={() => router.refresh()} />
        {photos.length > 1 && !cochees ? (
          <Button
            disabled={pending}
            onClick={() => {
              setChoisie(null);
              setCochees([]);
            }}
          >
            Jeter plusieurs photos
          </Button>
        ) : null}
        {loose.length ? <Button onClick={() => setPicking((v) => !v)}>Prendre dans les photos à trier ({loose.length})</Button> : null}
        {retouchReady && photos.some((p) => !isMannequin(p.retouch) && retouchState(p.retouch) !== "done" && p.displayPath) ? (
          <Button
            variant="ghost"
            disabled={bulk != null || pending}
            title="Retouche douce automatique de chaque photo pas encore retouchée. Les originaux sont gardés."
            onClick={async () => {
              setError(null);
              const todo = photos.filter((p) => !isMannequin(p.retouch) && retouchState(p.retouch) !== "done" && p.displayPath && p.originalUrl);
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
            {bulk ?? "Retoucher toutes les photos"}
          </Button>
        ) : null}
        {retouchReady && photos.some((p) => p.displayPath) ? (
          <Button variant="ghost" disabled={pending} onClick={() => setBackground(true)}>
            Fond avec Gemini
          </Button>
        ) : null}
        {error ? <span role="alert" className="text-sm font-bold text-danger">{error}</span> : null}
      </div>

      {picking && loose.length > 0 ? (
        <div className="border border-line bg-sunken p-3">
          <p className="m-0 mb-2 text-sm text-muted">Cochez les photos de cet article, puis « Ajouter ».</p>
          <ul className="m-0 grid list-none grid-cols-[repeat(auto-fill,minmax(96px,1fr))] gap-2 p-0">
            {loose.map((p) => {
              const on = selected.includes(p.id);
              return (
                <li key={p.id}>
                  <button
                    type="button"
                    aria-pressed={on}
                    onClick={() => setSelected((s) => (on ? s.filter((x) => x !== p.id) : [...s, p.id]))}
                    className={cn("block w-full overflow-hidden border-2 bg-placeholder p-0", on ? "border-pin" : "border-transparent")}
                    title={p.name}
                  >
                    {p.thumbUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element -- lien signé temporaire
                      <img src={p.thumbUrl} alt={p.name} className="aspect-[3/4] w-full object-cover" />
                    ) : null}
                    <span className="block truncate px-1 py-0.5 text-xs text-subtle">{p.takenAt ? timeFmt.format(new Date(p.takenAt)) : p.name}</span>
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
                others={photos.filter((p) => p.id !== current.id && p.displayPath && !isMannequin(p.retouch)).map(asRetouchable)}
                onClose={() => setRetouching(null)}
                onSaved={() => {
                  setRetouching(null);
                  router.refresh();
                }}
              />
            );
          })()
        : null}

      {background ? (
        <GeminiBackground
          photos={photos.filter((p) => p.displayPath && p.originalUrl && !isMannequin(p.retouch))}
          onClose={() => setBackground(false)}
          onSaved={() => router.refresh()}
        />
      ) : null}

      {preview ? (
        <div role="dialog" aria-label="Aperçu" className="fixed inset-0 z-50 flex cursor-zoom-out items-center justify-center bg-ink p-4" onClick={() => setPreview(null)}>
          {/* eslint-disable-next-line @next/next/no-img-element -- lien signé temporaire */}
          <img src={preview} alt="" className="max-h-full max-w-full object-contain" />
        </div>
      ) : null}
    </div>
  );
}
