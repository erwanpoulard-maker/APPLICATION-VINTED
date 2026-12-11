"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import type { ItemSizing } from "@/lib/sizing/for-item";
import { applySize, confirmModel } from "./size-actions";

/** Taille d'un jean d'après les mesures saisies, et piste de modèle à confirmer. */
export function SizeAdvice({ itemId, sizing, modelInTitle }: { itemId: string; sizing: ItemSizing; modelInTitle: boolean }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const { estimate, proposed, conflict, otherBrandGuide } = sizing;
  const run = (fn: () => Promise<{ error?: string }>) =>
    start(async () => {
      const r = await fn();
      setError(r.error ?? null);
    });

  return (
    <div className="flex flex-col gap-2 text-sm">
      <p className="m-0">
        D’après vos mesures : <strong className="tabular-nums">{estimate.label}</strong>
      </p>
      {estimate.notes.map((n) => (
        <p key={n} className="m-0 text-xs text-subtle">
          {n}
        </p>
      ))}
      {otherBrandGuide ? <p className="m-0 text-xs text-subtle">Barème {otherBrandGuide} utilisé par défaut : W et L sont des pouces pour toutes les marques, le FR reste indicatif.</p> : null}
      {conflict ? <p className="m-0 rounded-md border border-warn-line bg-warn-soft px-3 py-2 text-xs text-warn-ink">{conflict}</p> : null}
      {proposed ? (
        <div>
          <Button variant="primary" disabled={pending} onClick={() => run(() => applySize(itemId, proposed))}>
            Mettre la taille « {proposed} »
          </Button>
        </div>
      ) : null}
      {estimate.model ? (
        <div className="mt-1 rounded-md border border-line bg-sunken px-3 py-2">
          <p className="m-0 text-xs">Piste, pas une certitude : {estimate.model.text}</p>
          {!modelInTitle ? (
            <Button className="mt-2" disabled={pending} onClick={() => run(() => confirmModel(itemId, estimate.model!.model))}>
              L’étiquette dit bien {estimate.model.model} : l’ajouter au titre
            </Button>
          ) : null}
        </div>
      ) : null}
      {error ? <p role="alert" className="m-0 text-xs text-warn-ink">{error}</p> : null}
    </div>
  );
}
