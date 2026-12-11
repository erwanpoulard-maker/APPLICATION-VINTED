"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import type { PublishSettings } from "@/lib/domain/publish-plan";
import { savePublishSettings, type FormState } from "./actions";

const DAYS = [
  { v: 1, l: "lun" },
  { v: 2, l: "mar" },
  { v: 3, l: "mer" },
  { v: 4, l: "jeu" },
  { v: 5, l: "ven" },
  { v: 6, l: "sam" },
  { v: 0, l: "dim" },
];

const INPUT = "h-[38px] rounded-md border border-line-strong bg-surface px-3 text-sm text-ink outline-none focus:border-pin";

/** « 5 annonces par jour à 17 h, du lundi au dimanche ». */
export function PublishSettingsForm({ initial, dbReady }: { initial: PublishSettings; dbReady: boolean }) {
  const [state, action, pending] = useActionState<FormState, FormData>(savePublishSettings, {});
  return (
    <form action={action} className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <input name="per_day" type="number" min={1} max={50} defaultValue={initial.perDay} aria-label="Annonces par jour" className={`${INPUT} w-20 tabular-nums`} />
        annonces par jour, à
        <input name="time" type="time" defaultValue={initial.time} aria-label="Heure de publication" className={INPUT} />
        <span className="flex flex-wrap gap-1">
          {DAYS.map((d) => (
            <label key={d.v} className="flex cursor-pointer items-center gap-1 rounded-md border border-line-strong px-2 py-1.5 text-xs has-[:checked]:border-pin has-[:checked]:bg-pin-soft">
              <input type="checkbox" name="days" value={d.v} defaultChecked={initial.days.includes(d.v)} className="sr-only" />
              {d.l}
            </label>
          ))}
        </span>
        <Button type="submit" disabled={pending}>
          {pending ? "Enregistrement…" : "Enregistrer"}
        </Button>
        {state.saved && !pending ? <span className="text-xs text-pin-ink">Enregistré</span> : null}
      </div>
      {!dbReady ? <p className="m-0 text-xs text-subtle">Réglage par défaut affiché : il sera modifiable une fois la base mise à jour.</p> : null}
      {state.error ? <p className="m-0 rounded-sm border px-2 py-1 text-xs tone-orange">{state.error}</p> : null}
    </form>
  );
}
