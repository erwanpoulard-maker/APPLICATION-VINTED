"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { renameShop, type ShopFormState } from "./actions";

const INPUT =
  "h-[38px] rounded-md border border-line-strong bg-surface px-3 text-sm text-ink outline-none focus:border-pin focus:shadow-[0_0_0_3px_rgb(14_107_79/0.15)]";

export function RenameShopForm({ id, name }: { id: string; name: string }) {
  const [state, action, pending] = useActionState<ShopFormState, FormData>(renameShop, {});
  return (
    <form action={action} className="flex flex-wrap items-center gap-2">
      <input type="hidden" name="shop" value={id} />
      <label className="flex items-center gap-2 text-[13px]">
        <span className="text-subtle">Nom</span>
        <input name="name" defaultValue={name} maxLength={40} className={`${INPUT} w-48`} />
      </label>
      <Button type="submit" variant="secondary" disabled={pending}>
        {pending ? "…" : "Renommer"}
      </Button>
      {state.saved ? <span className="text-xs text-pin-ink">Enregistré</span> : null}
      {state.error ? <span className="text-xs text-warn-ink">{state.error}</span> : null}
    </form>
  );
}

