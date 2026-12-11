"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { nextStep, previousStep } from "@/lib/domain/stages";
import type { ItemStatus } from "@/lib/domain/status";
import { formatCentsInput, parseEurosToCents } from "@/lib/money";
import { moveItem } from "./status-actions";

/**
 * Le bouton de l'étape suivante (« Mis en vente », « Vendu », « Expédié »),
 * et un lien discret pour revenir en arrière après un clic de trop.
 * « Vendu » demande le prix de vente, prérempli avec le prix affiché.
 */
export function StepButtons({
  itemId,
  status,
  priceCents,
  compact = false,
  muted = false,
}: {
  itemId: string;
  status: ItemStatus;
  priceCents: number | null;
  compact?: boolean;
  /** Fiche pas encore complète : le bouton reste là, mais sans attirer l'œil. */
  muted?: boolean;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [askPrice, setAskPrice] = useState(false);
  const [price, setPrice] = useState(formatCentsInput(priceCents) ?? "");
  const next = nextStep(status);
  const back = previousStep(status);

  const go = (to: ItemStatus, sale?: number | null) =>
    start(async () => {
      setError(null);
      const r = await moveItem(itemId, to, sale);
      if (r.error) setError(r.error);
      else {
        setAskPrice(false);
        router.refresh();
      }
    });

  return (
    <span className={`flex flex-wrap items-center gap-2 ${compact ? "justify-end" : ""}`}>
      {askPrice ? (
        <form
          className="flex items-center gap-1.5"
          onSubmit={(e) => {
            e.preventDefault();
            go("vendu", parseEurosToCents(price));
          }}
        >
          <label className="flex items-center gap-1 text-xs whitespace-nowrap text-muted">
            Vendu à
            <input
              autoFocus
              inputMode="decimal"
              value={price}
              onChange={(e) => setPrice(e.target.value)}
              aria-label="Prix de vente en euros"
              className="h-10 w-[84px] rounded-md border border-line-strong bg-surface px-2 text-sm tabular-nums md:h-8 md:w-[72px] outline-none focus:border-pin"
            />
            €
          </label>
          <Button type="submit" variant="primary" disabled={pending}>
            {pending ? "…" : "Confirmer"}
          </Button>
          <Button type="button" variant="ghost" onClick={() => setAskPrice(false)}>
            Annuler
          </Button>
        </form>
      ) : next ? (
        <Button variant={muted ? "secondary" : "primary"} title={next.hint} disabled={pending} onClick={() => (next.to === "vendu" ? setAskPrice(true) : go(next.to))}>
          {pending ? "…" : next.label}
        </Button>
      ) : null}
      {back && !askPrice ? (
        <button type="button" title={back.hint} disabled={pending} onClick={() => go(back.to)} className="text-xs text-subtle underline hover:text-ink">
          ↩ {back.label}
        </button>
      ) : null}
      {error ? <span className="text-xs text-warn-ink">{error}</span> : null}
    </span>
  );
}
