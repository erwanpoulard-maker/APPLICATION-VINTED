"use client";

import { plural } from "@/lib/text/plural";
import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardTitle } from "@/components/ui/card";
import { commitSession, CommitError, type CommitResult } from "@/lib/photos/commit";
import { describeGarment, type GroupingState } from "@/lib/photos/group-edit";
import { createClient } from "@/lib/supabase/client";
import { guessCategoryWithTitle } from "@/lib/catalog/vinted";
import type { PreparedPhoto } from "./import-analyzer";
import { autoRetouch, saveRetouch } from "@/lib/photos/retouch-render";
import { useWakeLock } from "@/lib/photos/wake-lock";

const RETOUCH_KEY = "pli-import-retouche";

import { NEW_ITEM as NEW, TargetSelect, targetsFor, type ItemChoice } from "./target-select";

export type AwaitingItem = ItemChoice;

/**
 * Dernière étape de l'import : chaque vêtement devient un article (ou rejoint
 * un article saisi avant la séance), les photos partent en ligne.
 */
export function CommitPanel({
  photos,
  grouping,
  unplaced,
  awaiting,
  existing,
  onTarget,
  onDone,
}: {
  existing: ItemChoice[];
  /** Change l'article visé (enregistré sur le vêtement, visible aussi sur sa carte). */
  onTarget: (groupKey: string, itemId: string | null) => void;
  photos: PreparedPhoto[];
  grouping: GroupingState;
  unplaced: string[];
  awaiting: AwaitingItem[];
  /** `images` : la première photo de chaque vêtement, dans l'ordre des articles. */
  onDone: (result: CommitResult, images: (string | null)[]) => void;
}) {
  // Articles saisis avant la séance : attribués dans l'ordre, modifiable.
  const targets = useMemo(() => targetsFor(grouping.groups, awaiting), [grouping.groups, awaiting]);
  const [progress, setProgress] = useState<{ done: number; total: number; label: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Choix mémorisé sur cet appareil ; désactivé tant qu'on ne l'a pas coché une fois.
  const [retouch, setRetouch] = useState(() => typeof window !== "undefined" && window.localStorage.getItem(RETOUCH_KEY) === "1");
  const byId = useMemo(() => new Map(photos.map((p) => [p.id, p])), [photos]);
  // Envoi en cours : l'écran du téléphone ne doit pas se verrouiller.
  useWakeLock(progress != null);
  const target = (key: string) => targets[key] ?? NEW;

  const chosen = grouping.groups.map((g) => target(g.key)).filter((v) => v !== NEW);
  const duplicateTarget = chosen.length !== new Set(chosen).size;
  const photoCount = grouping.groups.reduce((n, g) => n + g.photoIds.length, 0) + unplaced.length;
  const newCount = grouping.groups.filter((g) => target(g.key) === NEW).length;

  const run = async () => {
    setError(null);
    setProgress({ done: 0, total: photoCount, label: "Préparation" });
    try {
      const supabase = createClient();
      const result = await commitSession(supabase, {
        retouch: retouch
          ? async (display, photo) => {
              const done = await autoRetouch(display);
              await saveRetouch(supabase, photo, done, done.settings);
            }
          : undefined,
        photos: byId,
        grouping,
        unplaced,
        targets: grouping.groups.map((g) => ({ group: g, itemId: target(g.key) === NEW ? null : target(g.key) })),
        categoryKeyFor: (g) => guessCategoryWithTitle(g.info?.type, g.info?.title, g.info?.audience),
        onProgress: (done, total, label) => setProgress({ done, total, label }),
      });
      onDone(
        result,
        grouping.groups.map((g) => {
          const photo = byId.get(g.photoIds[0]);
          return photo?.versions ? URL.createObjectURL(photo.versions.display) : null;
        }),
      );
    } catch (e) {
      setError(
        e instanceof CommitError
          ? e.message
          : "L’envoi a été interrompu (réseau coupé ou écran verrouillé). Appuyez de nouveau sur le bouton : les photos déjà envoyées ne repartent pas, rien ne sera en double.",
      );
      setProgress(null);
    }
  };

  return (
    <Card id="creer" className="scroll-mt-20">
      <CardTitle aside="chaque vêtement devient un article avec ses photos">Créer les articles</CardTitle>
      <p className="m-0 mb-3 text-sm text-muted">
        Une photo oubliée ou un vêtement déjà en ligne ? Choisissez l’article dans la liste : les photos s’ajoutent à la fin de cet article.
      </p>
      {awaiting.length > 0 ? (
        <p className="m-0 mb-3 text-sm text-muted">
          Vous aviez saisi {plural(awaiting.length, "article(s)")} sans photo : les vêtements leur sont attribués dans l’ordre de prise de vue. Changez-le si besoin.
        </p>
      ) : null}
      <ol className="m-0 flex list-none flex-col border-t border-line p-0">
        {grouping.groups.map((g, i) => {
          const main = byId.get(g.photoIds[0]);
          return (
            <li key={g.key} className="flex flex-wrap items-center gap-4 border-b border-line py-2.5">
              {main?.thumbUrl ? (
                // eslint-disable-next-line @next/next/no-img-element -- image locale (objet Blob)
                <img src={main.thumbUrl} alt="" className="h-16 w-14 object-cover" />
              ) : (
                <span className="h-16 w-14 bg-placeholder" />
              )}
              <span className="min-w-0 flex-1">
                <strong>Vêtement {i + 1}</strong>, {plural(g.photoIds.length, "photo(s)")}
                {describeGarment(g.info) ? <span className="block truncate text-subtle">{describeGarment(g.info)}</span> : null}
              </span>
              <TargetSelect
                className="w-full md:w-auto md:max-w-[320px]"
                label={`Article pour le vêtement ${i + 1}`}
                value={target(g.key)}
                onChange={(v) => onTarget(g.key, v === NEW ? null : v)}
                awaiting={awaiting}
                existing={existing}
                disabled={progress != null}
              />
            </li>
          );
        })}
      </ol>
      {unplaced.length > 0 ? (
        <p className="m-0 mt-3 text-sm text-warn-ink">
          {plural(unplaced.length, "photo(s)")} en attente seront envoyées dans « Photos à trier » : « Chercher l’article » vous proposera l’article correspondant.
        </p>
      ) : null}
      {grouping.trash.length > 0 ? (
        <p className="m-0 mt-2 text-sm text-subtle">{plural(grouping.trash.length, "photo(s)")} à la corbeille ne seront pas envoyées (elles restent sur votre appareil).</p>
      ) : null}
      {duplicateTarget ? (
        <p role="alert" className="m-0 mt-3 bg-jaune px-4 py-3 font-semibold">
          Deux vêtements visent le même article : choisissez-en un autre ou « Nouvel article ».
        </p>
      ) : null}
      {error ? (
        <p role="alert" className="m-0 mt-3 bg-jaune px-4 py-3 font-semibold">
          {error}
        </p>
      ) : null}
      <label className="mt-5 flex items-start gap-3">
        <input
          type="checkbox"
          className="mt-1 size-5"
          checked={retouch}
          disabled={progress != null}
          onChange={(e) => {
            setRetouch(e.target.checked);
            window.localStorage.setItem(RETOUCH_KEY, e.target.checked ? "1" : "0");
          }}
        />
        <span>
          <strong className="font-bold">Retouche douce automatique</strong>
          <span className="block text-subtle">
            Lumière, couleur de la lampe, photo redressée et recadrée, fond plus calme. Les originaux sont aussi envoyés, intacts : sur la fiche, vous pouvez
            ajuster ou revenir à l’original.
          </span>
        </span>
      </label>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <Button variant="primary" onClick={() => void run()} disabled={progress != null || duplicateTarget}>
          {newCount > 0 ? `Créer ${plural(newCount, "article(s)")}` : "Rattacher les photos"} et envoyer {plural(photoCount, "photo(s)")}
        </Button>
        {progress ? (
          <span className="flex w-full flex-col gap-1.5 text-sm text-subtle tabular-nums md:w-auto" aria-live="polite">
            <span>
              {progress.label}, {progress.done} sur {progress.total} photos envoyées
            </span>
            <span className="h-2 w-full overflow-hidden bg-sunken md:w-64" aria-hidden="true">
              <span className="block h-full bg-pin transition-[width]" style={{ width: `${progress.total ? Math.round((progress.done / progress.total) * 100) : 0}%` }} />
            </span>
            <span className="text-xs">Gardez Vendia ouvert jusqu’au bout{" "}<span className="md:hidden">et l’écran allumé</span>.</span>
          </span>
        ) : null}
      </div>
    </Card>
  );
}
