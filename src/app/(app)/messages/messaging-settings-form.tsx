"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import type { MessagingSettings } from "@/lib/data/messages";
import { saveMessagingSettings, type FormState } from "./actions";

const DAYS = [
  { v: 1, l: "lun" },
  { v: 2, l: "mar" },
  { v: 3, l: "mer" },
  { v: 4, l: "jeu" },
  { v: 5, l: "ven" },
  { v: 6, l: "sam" },
  { v: 0, l: "dim" },
];
const INPUT = "h-8 rounded-md border border-line-strong bg-surface px-2 text-sm tabular-nums outline-none focus:border-pin";

export function MessagingSettingsForm({ initial }: { initial: MessagingSettings }) {
  const [state, action, pending] = useActionState<FormState, FormData>(saveMessagingSettings, {});
  const rows = [0, 1, 2].map((i) => initial.discounts[i] ?? null);
  return (
    <form action={action} className="flex flex-col gap-3 text-sm">
      <div className="flex flex-wrap items-center gap-2">
        Je dépose mes colis le
        <span className="flex flex-wrap gap-1">
          {DAYS.map((d) => (
            <label key={d.v} className="flex cursor-pointer items-center rounded-md border border-line-strong px-2 py-1 text-xs has-[:checked]:border-pin has-[:checked]:bg-pin-soft">
              <input type="checkbox" name="ship_days" value={d.v} defaultChecked={initial.shippingDays.includes(d.v)} className="sr-only" />
              {d.l}
            </label>
          ))}
        </span>
        avant
        <input name="cutoff" type="time" defaultValue={initial.cutoff} aria-label="Heure limite de dépôt" className={INPUT} />
      </div>
      <div className="flex flex-col gap-1.5">
        <span>Mes remises lot réglées dans Vinted (Vinted les applique tout seul ; recopiez-les ici) :</span>
        {rows.map((r, i) => (
          <span key={i} className="flex items-center gap-2">
            dès
            <input name={`min_${i}`} type="number" min={2} max={20} defaultValue={r?.min ?? ""} aria-label={`Nombre d’articles, palier ${i + 1}`} className={`${INPUT} w-16`} />
            articles : −
            <input name={`pct_${i}`} inputMode="decimal" defaultValue={r?.percent ?? ""} aria-label={`Pourcentage, palier ${i + 1}`} className={`${INPUT} w-16`} />%
          </span>
        ))}
      </div>
      <span className="flex items-center gap-2">
        <Button type="submit" disabled={pending}>
          {pending ? "Enregistrement…" : "Enregistrer"}
        </Button>
        {state.saved && !pending ? <span className="text-xs text-pin-ink">Enregistré</span> : null}
      </span>
      {!initial.dbReady ? <p className="m-0 text-xs text-subtle">Valeurs par défaut affichées : modifiables une fois la base mise à jour.</p> : null}
      {state.error ? <p className="m-0 rounded-sm border px-2 py-1 text-xs tone-orange">{state.error}</p> : null}
    </form>
  );
}
