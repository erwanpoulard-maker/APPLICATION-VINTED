"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { saveReminderDays, type MarginFormState } from "./actions";

export function ReminderForm({ initial }: { initial: number }) {
  const [state, action, pending] = useActionState<MarginFormState, FormData>(saveReminderDays, {});
  return (
    <form action={action} className="flex flex-col gap-2">
      <label className="flex flex-col gap-1.5 text-sm font-bold">
        Rappel « réexaminer le prix »
        <span className="flex items-center gap-2">
          <input
            name="days"
            inputMode="numeric"
            defaultValue={initial}
            aria-label="Nombre de jours après la mise en vente"
            className="h-[38px] w-20 border border-line-strong bg-surface px-3 text-sm text-ink tabular-nums outline-none focus:border-pin"
          />
          <span className="font-normal text-muted">jours après la mise en vente</span>
          <Button type="submit" disabled={pending}>
            {pending ? "Enregistrement…" : "Enregistrer"}
          </Button>
          {state.saved ? <span className="text-xs text-pin-ink">Enregistré</span> : null}
        </span>
        <span className="text-xs font-normal text-subtle">
          Un article en vente depuis ce délai revient dans « Rappels ». Les baisses proposées (J+7, J+14…) se règlent sur la page Rappels.
        </span>
      </label>
      {state.error ? <p className="m-0 border px-2 py-1 text-xs tone-orange">{state.error}</p> : null}
    </form>
  );
}
