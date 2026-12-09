"use client";

import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardTitle } from "@/components/ui/card";
import { commitSession, CommitError, type CommitResult } from "@/lib/photos/commit";
import { describeGarment, type GroupingState } from "@/lib/photos/group-edit";
import { createClient } from "@/lib/supabase/client";
import { guessCategoryKey } from "@/lib/vision/garment-text";
import type { PreparedPhoto } from "./import-analyzer";

export interface AwaitingItem {
  id: string;
  code: string;
  title: string | null;
}

export interface CategoryRef {
  id: string;
  key: string | null;
  name: string;
}

const NEW = "__nouveau__";

/**
 * Dernière étape de l'import : chaque vêtement devient un article (ou rejoint
 * un article saisi avant la séance), les photos partent en ligne.
 */
export function CommitPanel({
  photos,
  grouping,
  unplaced,
  awaiting,
  categories,
  onDone,
}: {
  photos: PreparedPhoto[];
  grouping: GroupingState;
  unplaced: string[];
  awaiting: AwaitingItem[];
  categories: CategoryRef[];
  onDone: (result: CommitResult) => void;
}) {
  // Articles saisis avant la séance : attribués dans l'ordre, modifiable.
  const defaults = useMemo(
    () => Object.fromEntries(grouping.groups.map((g, i) => [g.key, awaiting[i]?.id ?? NEW])),
    [grouping.groups, awaiting],
  );
  const [choice, setChoice] = useState<Record<string, string>>({});
  const [progress, setProgress] = useState<{ done: number; total: number; label: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const byId = useMemo(() => new Map(photos.map((p) => [p.id, p])), [photos]);
  const target = (key: string) => choice[key] ?? defaults[key] ?? NEW;

  const chosen = grouping.groups.map((g) => target(g.key)).filter((v) => v !== NEW);
  const duplicateTarget = chosen.length !== new Set(chosen).size;
  const photoCount = grouping.groups.reduce((n, g) => n + g.photoIds.length, 0) + unplaced.length;
  const newCount = grouping.groups.filter((g) => target(g.key) === NEW).length;

  const run = async () => {
    setError(null);
    setProgress({ done: 0, total: photoCount, label: "Préparation" });
    try {
      const result = await commitSession(createClient(), {
        photos: byId,
        grouping,
        unplaced,
        targets: grouping.groups.map((g) => ({ group: g, itemId: target(g.key) === NEW ? null : target(g.key) })),
        categoryIdFor: (g) => {
          const key = guessCategoryKey(g.info?.type);
          return categories.find((c) => c.key === key)?.id ?? null;
        },
        onProgress: (done, total, label) => setProgress({ done, total, label }),
      });
      onDone(result);
    } catch (e) {
      setError(e instanceof CommitError ? e.message : "L’envoi a été interrompu. Relancez : rien ne sera envoyé en double.");
      setProgress(null);
    }
  };

  return (
    <Card className="border-pin">
      <CardTitle aside="chaque vêtement devient un article avec ses photos">Créer les articles</CardTitle>
      {awaiting.length > 0 ? (
        <p className="m-0 mb-3 text-sm text-muted">
          Vous aviez saisi {awaiting.length} article(s) sans photo : les vêtements leur sont attribués dans l’ordre de prise de vue. Changez-le si besoin.
        </p>
      ) : null}
      <ol className="m-0 flex list-none flex-col gap-2 p-0">
        {grouping.groups.map((g, i) => {
          const main = byId.get(g.photoIds[0]);
          return (
            <li key={g.key} className="flex flex-wrap items-center gap-3 rounded-md border border-line px-3 py-2">
              {main?.thumbUrl ? (
                // eslint-disable-next-line @next/next/no-img-element -- image locale (objet Blob)
                <img src={main.thumbUrl} alt="" className="size-12 rounded-sm object-cover" />
              ) : (
                <span className="size-12 rounded-sm bg-placeholder" />
              )}
              <span className="min-w-0 flex-1 text-sm">
                <strong>Vêtement {i + 1}</strong> · {g.photoIds.length} photo(s)
                {describeGarment(g.info) ? <span className="block truncate text-subtle">{describeGarment(g.info)}</span> : null}
              </span>
              <select
                aria-label={`Article pour le vêtement ${i + 1}`}
                value={target(g.key)}
                onChange={(e) => setChoice((c) => ({ ...c, [g.key]: e.target.value }))}
                disabled={progress != null}
                className="h-[34px] max-w-[280px] rounded-md border border-line-strong bg-surface px-2 text-sm"
              >
                <option value={NEW}>Nouvel article</option>
                {awaiting.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.code} · {a.title ?? "sans titre"}
                  </option>
                ))}
              </select>
            </li>
          );
        })}
      </ol>
      {unplaced.length > 0 ? (
        <p className="m-0 mt-3 text-sm text-warn-ink">
          {unplaced.length} photo(s) sans vêtement seront envoyées « à trier » : vous pourrez les ajouter depuis la fiche d’un article.
        </p>
      ) : null}
      {grouping.trash.length > 0 ? (
        <p className="m-0 mt-2 text-sm text-subtle">{grouping.trash.length} photo(s) à la corbeille ne seront pas envoyées (elles restent sur votre PC).</p>
      ) : null}
      {duplicateTarget ? (
        <p role="alert" className="m-0 mt-3 rounded-md border border-warn-line bg-warn-soft px-3 py-2 text-sm text-warn-ink">
          Deux vêtements visent le même article : choisissez-en un autre ou « Nouvel article ».
        </p>
      ) : null}
      {error ? (
        <p role="alert" className="m-0 mt-3 rounded-md border border-warn-line bg-warn-soft px-3 py-2 text-sm text-warn-ink">
          {error}
        </p>
      ) : null}
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <Button variant="primary" onClick={() => void run()} disabled={progress != null || duplicateTarget}>
          {newCount > 0 ? `Créer ${newCount} article(s)` : "Rattacher les photos"} et envoyer {photoCount} photo(s)
        </Button>
        {progress ? (
          <span className="text-sm text-subtle tabular-nums" aria-live="polite">
            {progress.label} · {progress.done} / {progress.total} photos envoyées
          </span>
        ) : null}
      </div>
    </Card>
  );
}
