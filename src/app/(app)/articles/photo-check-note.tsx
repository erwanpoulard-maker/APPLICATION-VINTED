"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { setPhotosComplete } from "./photo-check-actions";

/**
 * Signalement « Photos à compléter » avec, juste à côté, le bouton pour passer
 * outre : un clic et l'article redevient prêt, il ne sera plus signalé.
 * Variante `forced` : rappel discret sur la fiche, pour annuler ce choix.
 */
export function PhotoCheckNote({
  itemId,
  sentence,
  forced = false,
  compact = false,
}: {
  itemId: string;
  sentence: string;
  forced?: boolean;
  compact?: boolean;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const set = (complete: boolean) =>
    start(async () => {
      setError(null);
      const r = await setPhotosComplete(itemId, complete);
      if (r.error) setError(r.error);
      else router.refresh();
    });

  if (forced) {
    return (
      <p className="m-0 flex flex-wrap items-center gap-2 text-xs text-subtle">
        Photos jugées suffisantes par vous.
        <button type="button" onClick={() => set(false)} disabled={pending} className="cursor-pointer border-0 bg-transparent p-0 text-xs text-subtle underline">
          Revérifier les photos
        </button>
        {error ? <span className="text-warn-ink">{error}</span> : null}
      </p>
    );
  }

  return (
    <div
      role="status"
      className={`flex flex-wrap items-center gap-x-3 gap-y-1.5 rounded-md border border-warn-line bg-warn-soft text-warn-ink ${compact ? "px-2 py-1 text-xs" : "px-3 py-2 text-sm"}`}
    >
      <span className="min-w-0 flex-1">
        <strong className="font-[650]">📷 Photos à compléter</strong> · {sentence}
      </span>
      <Button
        variant="secondary"
        onClick={() => set(true)}
        disabled={pending}
        className={compact ? "h-7 px-2 text-xs" : "h-8 px-2.5 text-[13px]"}
        title="L'article redevient prêt à publier et ne sera plus signalé"
      >
        {pending ? "…" : "C’est bon comme ça"}
      </Button>
      {error ? <span className="basis-full text-xs">{error}</span> : null}
    </div>
  );
}
