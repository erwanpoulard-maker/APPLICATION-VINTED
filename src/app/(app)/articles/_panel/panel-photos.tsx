"use client";

import { useEffect, useState } from "react";
import { cn } from "@/components/ui/cn";

interface Photo {
  id: string;
  name: string | null;
  thumbUrl: string | null;
  displayUrl: string | null;
}

/** Grande photo + vignettes cliquables ; un clic sur la grande photo l'affiche en plein écran. */
export function PanelPhotos({ photos, tall = false }: { photos: Photo[]; tall?: boolean }) {
  const [current, setCurrent] = useState(0);
  const [zoom, setZoom] = useState(false);
  useEffect(() => {
    if (!zoom) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setZoom(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [zoom]);
  const shown = photos[Math.min(current, photos.length - 1)];
  if (!shown) return <div className="flex aspect-[4/3] items-center justify-center rounded-md bg-placeholder text-sm text-subtle">Pas encore de photo</div>;
  return (
    <div className="flex flex-col gap-2">
      <button type="button" onClick={() => setZoom(true)} title="Agrandir" className="block cursor-zoom-in border-0 bg-transparent p-0">
        {/* eslint-disable-next-line @next/next/no-img-element -- lien signé temporaire vers le stockage privé */}
        <img
          src={shown.displayUrl ?? shown.thumbUrl ?? ""}
          alt={shown.name ?? ""}
          className={cn("w-full rounded-md bg-sunken object-contain", "max-h-[40dvh]", tall ? "md:max-h-[62vh]" : "md:max-h-[52vh]")}
        />
      </button>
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
        <ul className="m-0 flex list-none gap-1.5 overflow-x-auto p-0">
          {photos.map((p, i) => (
            <li key={p.id} className="shrink-0">
              <button
                type="button"
                onClick={() => setCurrent(i)}
                aria-label={`Photo ${i + 1}`}
                className={cn("block size-14 overflow-hidden rounded-sm border-2 p-0", i === current ? "border-pin" : "border-transparent")}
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
