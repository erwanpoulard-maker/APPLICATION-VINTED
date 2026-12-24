"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { setPhotosCompleteMany } from "../articles/photo-check-actions";

/** Valide d'un coup les photos de tous les articles qui n'attendaient que ça. */
export function MarkAllReady({ ids }: { ids: string[] }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<string | null>(null);
  if (!ids.length) return null;
  return (
    <div className="mb-3 flex flex-wrap items-center gap-x-5 gap-y-2">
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
        {pending ? "Enregistrement…" : ids.length > 1 ? `Les ${ids.length} sont prêts comme ça` : "C’est prêt comme ça"}
      </Button>
      <span className="text-subtle">Vos photos suffisent ? Un clic, et ils passent dans le planning.</span>
      {msg ? <span className="text-xs text-warn-ink">{msg}</span> : null}
    </div>
  );
}
