"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { createShop, renameShop, type ShopFormState } from "./actions";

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

const SUGGEST = ["F", "M", "B", "C", "D", "E", "G", "H"];

export function CreateShopForm({ used }: { used: string[] }) {
  const [state, action, pending] = useActionState<ShopFormState, FormData>(createShop, {});
  const free = SUGGEST.find((l) => !used.includes(l)) ?? "";
  return (
    <form action={action} className="flex flex-col gap-3">
      <div className="flex flex-wrap items-end gap-3">
        <label className="flex flex-col gap-1.5 text-[13px] font-[550]">
          Nom de la boutique
          <input name="name" required maxLength={40} placeholder="Maman" className={`${INPUT} w-56`} />
        </label>
        <label className="flex flex-col gap-1.5 text-[13px] font-[550]">
          Lettre des numéros
          <input name="prefix" required maxLength={3} defaultValue={free} placeholder="M" className={`${INPUT} w-20 font-mono uppercase`} />
        </label>
        <Button type="submit" variant="primary" disabled={pending}>
          {pending ? "Création…" : "Créer la boutique"}
        </Button>
      </div>
      <p className="m-0 text-xs text-subtle">
        La lettre sert aux numéros d’articles (M-0001…), pour ne jamais confondre un sac de votre mère avec un des vôtres. Déjà prises : {used.join(", ") || "aucune"}.
      </p>
      {state.error ? <p className="m-0 rounded-sm border px-2 py-1 text-xs tone-orange">{state.error}</p> : null}
    </form>
  );
}
