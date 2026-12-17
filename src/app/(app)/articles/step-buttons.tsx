"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { nextStep, previousStep } from "@/lib/domain/stages";
import type { ItemStatus } from "@/lib/domain/status";
import { formatCentsInput, parseEurosToCents } from "@/lib/money";
import { moveItem } from "./status-actions";

/** Ce qui s'affiche juste après un clic, pour qu'il n'y ait pas de doute sur ce qui a été noté. */
const DONE_TEXT: Partial<Record<ItemStatus, string>> = {
  publie: "Noté dans Vendia : en vente. Rien n’a changé sur Vinted.",
  vendu: "Noté dans Vendia : vendu, à expédier.",
  expedie: "Noté dans Vendia : expédié.",
  pret: "Noté dans Vendia : de retour en création.",
};

/**
 * Le bouton de l'étape suivante (« Marquer en vente », « Marquer vendu », « Marquer expédié »),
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
  const [done, setDone] = useState<string | null>(null);
  const next = nextStep(status);
  const back = previousStep(status);

  const go = (to: ItemStatus, sale?: number | null) =>
    start(async () => {
      setError(null);
      const r = await moveItem(itemId, to, sale);
      if (r.error) setError(r.error);
      else {
        setAskPrice(false);
        setDone(DONE_TEXT[to] ?? null);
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
        <button type="button" title={back.hint} disabled={pending} onClick={() => go(back.to)} className="h-8 rounded-md border border-line-strong bg-surface px-2.5 text-xs font-[550] text-ink hover:bg-pin-soft disabled:opacity-40">
          ↩ {back.label}
        </button>
      ) : null}
      {done && !pending ? <span role="status" className="text-xs text-pin-ink">{done}</span> : null}
      {error ? <span className="text-xs text-warn-ink">{error}</span> : null}
    </span>
  );
}
