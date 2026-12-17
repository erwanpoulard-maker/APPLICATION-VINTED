"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { setPhotosCompleteMany } from "../articles/photo-check-actions";

/** Valide d'un coup les photos de tous les articles qui n'attendaient que ça. */
export function MarkAllReady({ ids, others }: { ids: string[]; others: number }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<string | null>(null);
  if (!ids.length) return null;
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-md border border-pin/30 bg-pin-soft/50 px-3 py-2">
      <Button
        variant="primary"
        disabled={pending}
        onClick={() =>
          start(async () => {
            const r = await setPhotosCompleteMany(ids);
            setMsg(r.error ?? null);
            if (!r.error) router.refresh();
          })
        }
      >
        {pending ? "Enregistrement…" : `✓ Tout marquer prêt (${ids.length})`}
      </Button>
      <span className="text-xs text-muted">
        Les photos de ces {ids.length} articles sont validées d’un coup : ils passent dans le planning.
        {others ? ` ${others} autre${others > 1 ? "s" : ""} attend${others > 1 ? "ent" : ""} encore un prix, un état ou une catégorie : ouvre la fiche.` : ""}
      </span>
      {msg ? <span className="text-xs text-warn-ink">{msg}</span> : null}
    </div>
  );
}
