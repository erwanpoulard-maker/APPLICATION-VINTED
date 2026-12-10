"use client";

import { useState } from "react";
import { cn } from "@/components/ui/cn";

interface Photo {
  id: string;
  name: string | null;
  thumbUrl: string | null;
  displayUrl: string | null;
}

/** Grande photo + vignettes cliquables. */
export function PanelPhotos({ photos }: { photos: Photo[] }) {
  const [current, setCurrent] = useState(0);
  const shown = photos[Math.min(current, photos.length - 1)];
  if (!shown) return <div className="flex aspect-[4/3] items-center justify-center rounded-md bg-placeholder text-sm text-subtle">Pas encore de photo</div>;
  return (
    <div className="flex flex-col gap-2">
      {/* eslint-disable-next-line @next/next/no-img-element -- lien signé temporaire vers le stockage privé */}
      <img src={shown.displayUrl ?? shown.thumbUrl ?? ""} alt={shown.name ?? ""} className="max-h-[52vh] w-full rounded-md bg-sunken object-contain" />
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
