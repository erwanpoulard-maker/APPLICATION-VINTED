"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { reminderAct } from "./actions";

export function ReminderButtons({ id }: { id: string }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const go = (act: "fait" | "semaine") =>
    start(async () => {
      setError(null);
      const r = await reminderAct(id, act);
      if (r.error) setError(r.error);
    });
  return (
    <span className="flex flex-wrap items-center gap-2">
      <Button variant="primary" disabled={pending} onClick={() => go("fait")} title="J’ai revu le prix (ou je le garde) : prochain rappel dans le délai choisi">
        C’est fait
      </Button>
      <Button disabled={pending} onClick={() => go("semaine")}>
        Dans une semaine
      </Button>
      {error ? <span className="text-xs text-warn-ink">{error}</span> : null}
    </span>
  );
}
