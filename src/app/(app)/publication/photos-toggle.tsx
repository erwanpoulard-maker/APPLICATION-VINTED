"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { PanelPhotos } from "../articles/_panel/panel-photos";
import { loadItemPhotos } from "../articles/photo-actions";

type Loaded = NonNullable<Awaited<ReturnType<typeof loadItemPhotos>>>;

/** « Photos » sur une ligne d'« À publier » : voir, jeter, ajouter ou changer la principale sans quitter la page. */
export function PhotosToggle({ code, count }: { code: string; count?: number }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [data, setData] = useState<Loaded | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const d = await loadItemPhotos(code);
      if (!d) setError("Article introuvable.");
      setData(d);
    } catch {
      setError("Photos non chargées, réessayez.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <button
        type="button"
        aria-expanded={open}
        onClick={() => {
          const next = !open;
          setOpen(next);
          if (next && !data) void load();
        }}
        className="rv-lien"
      >
        {open ? "Fermer les photos" : `Photos${count != null ? ` (${count})` : ""}`}
      </button>
      {open ? (
        <div className="basis-full bg-sunken p-4">
          {loading && !data ? <p className="m-0 text-sm text-subtle">Chargement des photos…</p> : null}
          {error ? <p className="m-0 text-sm text-warn-ink">{error}</p> : null}
          {data ? (
            <div className="max-w-[460px]">
              <PanelPhotos
                photos={data.photos}
                itemId={data.itemId}
                onChange={() => {
                  void load();
                  router.refresh();
                }}
              />
            </div>
          ) : null}
        </div>
      ) : null}
    </>
  );
}
