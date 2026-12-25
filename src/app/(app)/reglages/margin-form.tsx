"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { saveFees, saveMinMargin, type MarginFormState } from "./actions";

export function MarginForm({ initial }: { initial: string }) {
  const [state, action, pending] = useActionState<MarginFormState, FormData>(saveMinMargin, {});
  return (
    <form action={action} className="flex flex-col gap-2">
      <label className="flex flex-col gap-1.5 text-sm font-bold">
        Marge minimale par article
        <span className="flex items-center gap-2">
          <input
            name="min_margin"
            inputMode="decimal"
            defaultValue={initial}
            placeholder="0,00 €"
            className="w-32"
          />
          <Button type="submit" disabled={pending}>
            {pending ? "Enregistrement…" : "Enregistrer"}
          </Button>
          {state.saved ? <span className="text-xs text-pin-ink">Enregistré</span> : null}
        </span>
        <span className="text-xs font-normal text-subtle">
          Le prix plancher d’un article ne descend jamais sous son prix d’achat plus cette marge. Laissez 0 si vous ne voulez pas de minimum.
        </span>
      </label>
      {state.error ? <p className="m-0 border px-2 py-1 text-xs tone-orange">{state.error}</p> : null}
    </form>
  );
}

/** Frais repris sur chaque nouvelle vente (emballage) ; ils se corrigent ensuite vente par vente. */
export function FeesForm({ initial }: { initial: string }) {
  const [state, action, pending] = useActionState<MarginFormState, FormData>(saveFees, {});
  return (
    <form action={action} className="flex flex-col gap-2">
      <label className="flex flex-col gap-1.5 text-sm font-bold">
        Frais habituels par vente
        <span className="flex items-center gap-2">
          <input name="fees" inputMode="decimal" defaultValue={initial} placeholder="0,30 €" className="w-32" />
          <Button type="submit" disabled={pending}>
            {pending ? "Enregistrement…" : "Enregistrer"}
          </Button>
          {state.saved ? <span className="text-xs text-pin-ink">Enregistré</span> : null}
        </span>
        <span className="text-xs font-normal text-subtle">
          Enveloppe, scotch, étiquette. Retirés du bénéfice de chaque nouvelle vente ; vous pouvez les corriger sur la fiche de l’article vendu.
        </span>
      </label>
      {state.error ? <p className="m-0 border px-2 py-1 text-xs tone-orange">{state.error}</p> : null}
    </form>
  );
}
