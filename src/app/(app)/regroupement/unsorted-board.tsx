"use client";

import { plural } from "@/lib/text/plural";
import { useState, useTransition } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { cn } from "@/components/ui/cn";
import { attachPhotos } from "../articles/photo-actions";
import { findMatchingItems, trashUnsorted, trashUnsortedMany, type MatchCandidate } from "./actions";

interface Photo {
  id: string;
  name: string;
  takenAt: string | null;
  thumbUrl: string | null;
}

const timeFmt = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Paris" });

/**
 * Photos en attente : chaque photo peut être cherchée par l'IA parmi les
 * articles existants, ou rangée à la main. Rien n'est rattaché sans un clic.
 */
export function UnsortedBoard({ photos, items }: { photos: Photo[]; items: { id: string; code: string; title: string | null }[] }) {
  const [selected, setSelected] = useState<string[]>([]);
  const [target, setTarget] = useState("");
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const run = (fn: () => Promise<{ error?: string }>) =>
    start(async () => {
      const r = await fn();
      if (r.error) setError(r.error);
      else {
        setError(null);
        setSelected([]);
      }
    });
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <Button className="h-8 px-2 text-xs" onClick={() => setSelected(selected.length === photos.length ? [] : photos.map((p) => p.id))}>
          {selected.length === photos.length ? "Tout désélectionner" : "Tout sélectionner"}
        </Button>
        {selected.length > 0 ? (
          <>
            <strong>{plural(selected.length, "sélectionnée(s)")}</strong>
            <select
              aria-label="Ranger la sélection dans l’article"
              value={target}
              onChange={(e) => setTarget(e.target.value)}
              className="h-8 max-w-[260px] rounded-md border border-line-strong bg-surface px-1.5 text-xs"
            >
              <option value="">Ranger dans…</option>
              {items.map((i) => (
                <option key={i.id} value={i.id}>
                  {i.code} · {i.title ?? "sans titre"}
                </option>
              ))}
            </select>
            <Button className="h-8 px-2 text-xs" disabled={!target || pending} onClick={() => run(() => attachPhotos(target, selected))}>
              Ranger
            </Button>
            <Button className="h-8 px-2 text-xs" disabled={pending} onClick={() => run(() => trashUnsortedMany(selected))}>
              🗑 Mettre à la corbeille
            </Button>
          </>
        ) : (
          <span className="text-xs text-subtle">Cochez des photos pour les ranger ou les écarter d’un coup.</span>
        )}
        {error ? <span className="text-xs text-warn-ink">{error}</span> : null}
      </div>
      <ul className={cn("m-0 grid list-none grid-cols-[repeat(auto-fill,minmax(260px,1fr))] gap-3 p-0", pending && "opacity-60")}>
        {photos.map((p) => (
          <UnsortedCard
            key={p.id}
            photo={p}
            items={items}
            selected={selected.includes(p.id)}
            onToggle={() => setSelected((sel) => (sel.includes(p.id) ? sel.filter((x) => x !== p.id) : [...sel, p.id]))}
          />
        ))}
      </ul>
    </div>
  );
}

function UnsortedCard({
  photo,
  items,
  selected,
  onToggle,
}: {
  photo: Photo;
  items: { id: string; code: string; title: string | null }[];
  selected: boolean;
  onToggle: () => void;
}) {
  const [pending, start] = useTransition();
  const [search, setSearch] = useState<{ running: boolean; matches?: MatchCandidate[]; error?: string }>({ running: false });
  const [manual, setManual] = useState("");
  const [error, setError] = useState<string | null>(null);

  const attach = (itemId: string) =>
    start(async () => {
      const r = await attachPhotos(itemId, [photo.id]);
      if (r.error) setError(r.error);
    });

  return (
    <li className={cn("flex flex-col gap-2 rounded-lg border bg-surface p-2.5", selected ? "border-pin ring-2 ring-pin" : "border-line", pending && "opacity-60")}>
      <div className="flex gap-2.5">
        {photo.thumbUrl ? (
          // eslint-disable-next-line @next/next/no-img-element -- lien signé temporaire vers le stockage privé
          <img src={photo.thumbUrl} alt={photo.name} className="aspect-[3/4] w-28 shrink-0 rounded-md object-cover" />
        ) : (
          <span className="aspect-[3/4] w-28 shrink-0 rounded-md bg-placeholder" />
        )}
        <div className="flex min-w-0 flex-col gap-2">
          <label className="flex items-center gap-1.5 truncate text-xs text-subtle">
            <input type="checkbox" checked={selected} onChange={onToggle} className="size-3.5 accent-pin" />
            {photo.takenAt ? timeFmt.format(new Date(photo.takenAt)) : photo.name}
          </label>
          <Button
            onClick={async () => {
              setSearch({ running: true });
              setSearch({ running: false, ...(await findMatchingItems(photo.id)) });
            }}
            disabled={search.running || pending}
          >
            {search.running ? "Recherche…" : "🔍 Chercher l’article"}
          </Button>
          <div className="flex gap-1">
            <select
              aria-label="Ranger dans l’article"
              value={manual}
              onChange={(e) => setManual(e.target.value)}
              className="h-8 min-w-0 flex-1 rounded-md border border-line-strong bg-surface px-1.5 text-xs"
            >
              <option value="">Ranger dans…</option>
              {items.map((i) => (
                <option key={i.id} value={i.id}>
                  {i.code} · {i.title ?? "sans titre"}
                </option>
              ))}
            </select>
            <Button className="h-8 px-2 text-xs" disabled={!manual || pending} onClick={() => attach(manual)}>
              OK
            </Button>
          </div>
          <button
            type="button"
            className="self-start text-xs text-subtle underline hover:text-ink"
            onClick={() =>
              start(async () => {
                const r = await trashUnsorted(photo.id);
                if (r.error) setError(r.error);
              })
            }
          >
            Écarter (corbeille)
          </button>
        </div>
      </div>

      {search.error || error ? <p className="m-0 text-xs text-warn-ink">{search.error ?? error}</p> : null}
      {search.matches ? (
        search.matches.length === 0 ? (
          <p className="m-0 text-xs text-subtle">Aucun article ne correspond vraiment. Rangez-la à la main ou écartez-la.</p>
        ) : (
          <ul className="m-0 flex list-none flex-col gap-1.5 p-0">
            {search.matches.map((m) => (
              <li key={m.itemId} className="flex items-center gap-2 rounded-md border border-line bg-sunken p-1.5">
                {m.thumbUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element -- lien signé temporaire
                  <img src={m.thumbUrl} alt="" className="size-11 shrink-0 rounded-sm object-cover" />
                ) : null}
                <span className="flex min-w-0 flex-1 flex-col text-xs">
                  <span className="truncate font-[550]">
                    <Link href={`/articles/${m.code}`} target="_blank">
                      {m.code}
                    </Link>{" "}
                    · {m.title ?? "sans titre"}
                  </span>
                  <span className={cn(m.confidence >= 0.8 ? "text-pin-ink" : "text-warn-ink")}>
                    {Math.round(m.confidence * 100)} % · {m.reason}
                  </span>
                </span>
                <Button className="h-8 shrink-0 px-2 text-xs" onClick={() => attach(m.itemId)} disabled={pending}>
                  Ajouter ici
                </Button>
              </li>
            ))}
          </ul>
        )
      ) : null}
    </li>
  );
}
