"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import type { LifecycleRule } from "@/lib/domain/lifecycle";
import { saveLifecycleRules, type FormState } from "../publication/actions";

const INPUT = "h-8 rounded-md border border-line-strong bg-surface px-2 text-sm tabular-nums outline-none focus:border-pin";

/** Jusqu'à quatre étapes : « J+7 baisse de 10 % », « J+14 republier »… */
export function LifecycleRulesForm({ rules, dbReady }: { rules: LifecycleRule[]; dbReady: boolean }) {
  const [state, action, pending] = useActionState<FormState, FormData>(saveLifecycleRules, {});
  const rows = [0, 1, 2, 3].map((i) => rules[i] ?? null);
  return (
    <form action={action} className="flex flex-col gap-2 text-sm">
      {rows.map((r, i) => (
        <div key={i} className="flex flex-wrap items-center gap-2">
          J+
          <input name={`day_${i}`} type="number" min={1} max={365} defaultValue={r?.day ?? ""} aria-label={`Jour de l’étape ${i + 1}`} className={`${INPUT} w-16`} />
          <select name={`action_${i}`} defaultValue={r?.action ?? ""} aria-label={`Action de l’étape ${i + 1}`} className={INPUT}>
            <option value="">(pas d’étape)</option>
            <option value="baisse">proposer une baisse de</option>
            <option value="republier">proposer de republier</option>
          </select>
          <input name={`percent_${i}`} inputMode="decimal" defaultValue={r?.percent ?? ""} placeholder="10" aria-label={`Pourcentage de l’étape ${i + 1}`} className={`${INPUT} w-14`} />
          %
        </div>
      ))}
      <div className="flex items-center gap-2">
        <Button type="submit" disabled={pending}>
          {pending ? "Enregistrement…" : "Enregistrer les étapes"}
        </Button>
        {state.saved && !pending ? <span className="text-xs text-pin-ink">Enregistré</span> : null}
      </div>
      {!dbReady ? <p className="m-0 text-xs text-subtle">Étapes par défaut affichées : modifiables une fois la base mise à jour.</p> : null}
      {state.error ? <p className="m-0 rounded-sm border px-2 py-1 text-xs tone-orange">{state.error}</p> : null}
    </form>
  );
}
