"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { analyze, defaultSettings, downscale, render, retouchState, type Pixels } from "@/lib/photos/retouch";
import { autoRetouch, blobToPixels, declineRetouch, dropRetouch, pixelsToCanvas, saveRetouch } from "@/lib/photos/retouch-render";
import { createClient } from "@/lib/supabase/client";
import { PhotoRetouch, type RetouchablePhoto } from "./[code]/photo-retouch";

/**
 * Juste avant de publier : on propose de retoucher la photo principale, et
 * elle seule (c'est elle qui fait cliquer). Avant / après, un clic pour
 * garder, un clic pour refuser ; un refus est retenu, on ne repropose plus.
 */
export function MainPhotoOffer({ photo, compact = false }: { photo: RetouchablePhoto; compact?: boolean }) {
  const state = retouchState(photo.retouch);
  const router = useRouter();
  const [open, setOpen] = useState(!compact);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [adjust, setAdjust] = useState(false);
  const [ready, setReady] = useState(false);
  const before = useRef<HTMLCanvasElement>(null);
  const after = useRef<HTMLCanvasElement>(null);

  // Aperçu calculé seulement quand la proposition est ouverte (pas pour toute une liste).
  useEffect(() => {
    if (state !== "none" || !open || !photo.originalUrl) return;
    let alive = true;
    (async () => {
      try {
        const blob = await fetch(photo.originalUrl!, { cache: "no-store" }).then((r) => (r.ok ? r.blob() : Promise.reject(new Error())));
        const src: Pixels = downscale(await blobToPixels(blob), 700);
        const a = analyze(src);
        if (!alive || !before.current || !after.current) return;
        pixelsToCanvas(src, before.current);
        pixelsToCanvas(render(src, a, defaultSettings(a)), after.current);
        setReady(true);
      } catch {
        if (alive) setError("Aperçu impossible : rechargez la page.");
      }
    })();
    return () => {
      alive = false;
    };
  }, [state, open, photo.originalUrl]);

  const run = async (label: string, fn: () => Promise<{ error?: string }>) => {
    setBusy(label);
    setError(null);
    try {
      const r = await fn();
      if (r.error) setError(r.error);
      else router.refresh();
    } catch {
      setError("Ça n’a pas marché. Réessayez.");
    } finally {
      setBusy(null);
    }
  };
  const target = photo.displayPath ? { id: photo.id, displayPath: photo.displayPath } : null;
  if (!target) return null;

  const keep = () =>
    run("Retouche en pleine taille…", async () => {
      const blob = await fetch(photo.originalUrl!, { cache: "no-store" }).then((r) => r.blob());
      const done = await autoRetouch(blob);
      return saveRetouch(createClient(), target, done, done.settings);
    });
  const refuse = () => run("…", () => declineRetouch(createClient(), target));

  const editor = adjust ? (
    <PhotoRetouch
      photo={photo}
      others={[]}
      onClose={() => setAdjust(false)}
      onSaved={() => {
        setAdjust(false);
        router.refresh();
      }}
    />
  ) : null;

  if (state === "done") {
    if (compact) return <span className="text-xs text-subtle">✨ retouchée</span>;
    return (
      <p className="m-0 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-subtle">
        ✨ Photo principale retouchée : c’est elle qui part sur Vinted.
        <button type="button" className="text-pin underline" onClick={() => setAdjust(true)}>
          Ajuster
        </button>
        <button type="button" className="text-pin underline" disabled={busy != null} onClick={() => run("…", () => dropRetouch(createClient(), target))}>
          Revenir à l’original
        </button>
        {error ? <span className="text-warn-ink">{error}</span> : null}
        {editor}
      </p>
    );
  }
  if (state === "declined") {
    if (compact) return null;
    return (
      <p className="m-0 text-xs text-subtle">
        Photo principale gardée telle quelle.{" "}
        <button type="button" className="text-pin underline" onClick={() => setAdjust(true)}>
          Retoucher quand même
        </button>
        {editor}
      </p>
    );
  }

  if (!open) {
    return (
      <Button variant="ghost" className="h-8 px-2 text-xs" onClick={() => setOpen(true)} title="Voir la photo principale avant / après retouche douce">
        ✨ Photo principale
      </Button>
    );
  }

  return (
    <div className="flex w-full basis-full flex-col gap-2 rounded-md border border-line bg-sunken p-3">
      <p className="m-0 text-sm">
        <strong className="font-[550]">Retoucher la photo principale ?</strong>{" "}
        <span className="text-muted">Lumière, couleur de la lampe, cadrage. Le vêtement n’est pas modifié, l’original est gardé.</span>
      </p>
      <div className="grid max-w-[420px] grid-cols-2 gap-2">
        {[
          { ref: before, label: "Avant" },
          { ref: after, label: "Après" },
        ].map((v) => (
          <figure key={v.label} className="m-0 flex flex-col gap-1">
            <figcaption className="text-xs text-subtle">{v.label}</figcaption>
            <div className="flex aspect-[3/4] items-center justify-center overflow-hidden rounded-sm bg-placeholder">
              <canvas ref={v.ref} className="max-h-full max-w-full" style={{ width: "auto", height: "auto" }} />
            </div>
          </figure>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="primary" disabled={!ready || busy != null} onClick={() => void keep()}>
          Garder la retouche
        </Button>
        <Button disabled={busy != null} onClick={() => void refuse()}>
          Garder l’original
        </Button>
        <Button variant="ghost" disabled={busy != null} onClick={() => setAdjust(true)}>
          Ajuster…
        </Button>
        {compact ? (
          <Button variant="ghost" disabled={busy != null} onClick={() => setOpen(false)}>
            Plus tard
          </Button>
        ) : null}
        {busy ? <span className="text-xs text-subtle">{busy}</span> : null}
        {error ? <span role="alert" className="text-xs text-warn-ink">{error}</span> : null}
      </div>
      {editor}
    </div>
  );
}
