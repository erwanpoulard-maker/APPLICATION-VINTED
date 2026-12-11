"use client";

import { plural } from "@/lib/text/plural";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/components/ui/cn";
import { deleteForever, restoreMany } from "./actions";

interface Photo {
  id: string;
  name: string;
  thumbUrl: string | null;
}

/** Corbeille : restaurer, ou supprimer pour de bon après confirmation. */
export function TrashBoard({ photos }: { photos: Photo[] }) {
  const [selected, setSelected] = useState<string[]>([]);
  const [confirming, setConfirming] = useState(false);
  const [pending, start] = useTransition();
  const [message, setMessage] = useState<string | null>(null);
  const all = selected.length === photos.length;

  const run = (fn: () => Promise<{ error?: string; deleted?: number }>) =>
    start(async () => {
      const r = await fn();
      setMessage(r.error ?? (r.deleted != null ? `${plural(r.deleted, "photo(s) supprimée(s)")} définitivement.` : null));
      if (!r.error) setSelected([]);
      setConfirming(false);
    });

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <Button className="h-8 px-2 text-xs" onClick={() => setSelected(all ? [] : photos.map((p) => p.id))}>
          {all ? "Tout désélectionner" : "Tout sélectionner"}
        </Button>
        {selected.length > 0 && !confirming ? (
          <>
            <strong>{plural(selected.length, "sélectionnée(s)")}</strong>
            <Button className="h-8 px-2 text-xs" disabled={pending} onClick={() => run(() => restoreMany(selected))}>
              Restaurer
            </Button>
            <Button className="h-8 px-2 text-xs" disabled={pending} onClick={() => setConfirming(true)}>
              Supprimer définitivement…
            </Button>
          </>
        ) : null}
        {confirming ? (
          <span role="alert" className="flex flex-wrap items-center gap-2 rounded-md border border-warn-line bg-warn-soft px-3 py-1.5 text-warn-ink">
            Supprimer définitivement {plural(selected.length, "photo(s)")} ? Elles disparaissent du site (vos originaux restent sur le PC).
            <Button className="h-7 px-2 text-xs" disabled={pending} onClick={() => run(() => deleteForever(selected))}>
              Oui, supprimer
            </Button>
            <button type="button" className="text-xs underline" onClick={() => setConfirming(false)}>
              Annuler
            </button>
          </span>
        ) : null}
        {message ? <span className="text-xs text-subtle">{message}</span> : null}
      </div>
      <ul className={cn("m-0 grid list-none grid-cols-[repeat(auto-fill,minmax(110px,1fr))] gap-2 p-0", pending && "opacity-60")}>
        {photos.map((p) => {
          const on = selected.includes(p.id);
          return (
            <li key={p.id}>
              <label className={cn("block cursor-pointer overflow-hidden rounded-md border bg-placeholder", on ? "border-pin ring-2 ring-pin" : "border-line")}>
                {p.thumbUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element -- lien signé temporaire vers le stockage privé
                  <img src={p.thumbUrl} alt={p.name} className="aspect-[3/4] w-full object-cover opacity-80" />
                ) : null}
                <span className="flex items-center gap-1.5 px-1.5 py-1 text-[11px] text-subtle">
                  <input
                    type="checkbox"
                    checked={on}
                    onChange={() => setSelected((s) => (on ? s.filter((x) => x !== p.id) : [...s, p.id]))}
                    className="size-3.5 accent-pin"
                  />
                  <span className="truncate">{p.name}</span>
                </span>
              </label>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
