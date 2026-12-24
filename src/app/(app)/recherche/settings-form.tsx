"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { saveSourcingSettings } from "./actions";

export function SettingsForm({ minProfit, costPerSale }: { minProfit: string; costPerSale: string }) {
  const [state, action, pending] = useActionState(saveSourcingSettings, {});
  return (
    <form action={action} className="flex flex-wrap items-end gap-x-6 gap-y-4 text-sm">
      <label className="flex flex-col gap-1.5 font-bold">
        <span>Bénéfice minimum par vente (€)</span>
        <input name="min_profit" defaultValue={minProfit} inputMode="decimal" className="w-28" />
      </label>
      <label className="flex flex-col gap-1.5 font-bold">
        <span>Frais par vente, emballage (€)</span>
        <input name="cost_per_sale" defaultValue={costPerSale} inputMode="decimal" className="w-28" />
      </label>
      <Button type="submit" disabled={pending}>
        {pending ? "…" : "Enregistrer"}
      </Button>
      {state.error ? <span className="text-xs text-danger">{state.error}</span> : state.saved ? <span className="text-xs text-subtle">Enregistré.</span> : null}
    </form>
  );
}
