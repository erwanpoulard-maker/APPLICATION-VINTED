"use client";

import { useActionState, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { addItemsToLot, deleteLot, removeItemFromLot, saveLot, spreadLotCost, type FormState } from "./actions";

const INPUT = "h-[38px] rounded-md border border-line-strong bg-surface px-3 text-sm text-ink outline-none focus:border-pin";

export function LotForm({ initial }: { initial?: { id: string; code: string; supplier: string | null; bought_at: string | null; cost: string; notes: string | null } }) {
  const [state, action, pending] = useActionState<FormState, FormData>(saveLot, {});
  return (
    <form action={action} className="flex flex-wrap items-end gap-2 text-[13px]">
      <input type="hidden" name="id" value={initial?.id ?? ""} />
      <label className="flex flex-col gap-1 font-[550]">
        Code
        <input name="code" defaultValue={initial?.code} placeholder="PRL1" className={`${INPUT} w-24 uppercase`} />
      </label>
      <label className="flex flex-col gap-1 font-[550]">
        Fournisseur
        <input name="supplier" defaultValue={initial?.supplier ?? ""} placeholder="Grossiste, friperie…" className={`${INPUT} w-44`} />
      </label>
      <label className="flex flex-col gap-1 font-[550]">
        Acheté le
        <input name="bought_at" type="date" defaultValue={initial?.bought_at ?? ""} className={INPUT} />
      </label>
      <label className="flex flex-col gap-1 font-[550]">
        Prix total
        <input name="cost" inputMode="decimal" defaultValue={initial?.cost ?? ""} placeholder="120 €" className={`${INPUT} w-24`} />
      </label>
      <label className="flex flex-col gap-1 font-[550]">
        Note
        <input name="notes" defaultValue={initial?.notes ?? ""} placeholder="40 pièces, grade A" className={`${INPUT} w-48`} />
      </label>
      <Button type="submit" variant={initial ? "secondary" : "primary"} disabled={pending}>
        {pending ? "…" : initial ? "Enregistrer" : "Créer le lot"}
      </Button>
      {state.saved && !pending ? <span className="text-xs text-pin-ink">Enregistré</span> : null}
      {state.error ? <span className="w-full text-xs text-warn-ink">{state.error}</span> : null}
    </form>
  );
}

export function AddItemsForm({ lotId }: { lotId: string }) {
  const [state, action, pending] = useActionState<FormState, FormData>(addItemsToLot, {});
  return (
    <form action={action} className="flex flex-wrap items-center gap-2 text-sm">
      <input type="hidden" name="lot_id" value={lotId} />
      <input name="numbers" placeholder="A-0010 à A-0040, A-0045" aria-label="Numéros des articles" className={`${INPUT} w-64`} />
      <Button type="submit" disabled={pending}>
        {pending ? "…" : "Ajouter au lot"}
      </Button>
      {state.info ? <span className="text-xs text-pin-ink">{state.info}</span> : null}
      {state.error ? <span className="text-xs text-warn-ink">{state.error}</span> : null}
    </form>
  );
}

export function LotActions({ lotId, code, hasCost }: { lotId: string; code: string; hasCost: boolean }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<string | null>(null);
  const [confirm, setConfirm] = useState(false);
  return (
    <span className="flex flex-wrap items-center gap-2 text-xs">
      {hasCost ? (
        <Button
          type="button"
          className="h-8"
          disabled={pending}
          onClick={() =>
            start(async () => {
              const r = await spreadLotCost(lotId);
              setMsg(r.error ?? r.info ?? null);
              router.refresh();
            })
          }
        >
          Répartir le prix sur les articles sans prix d’achat
        </Button>
      ) : null}
      {confirm ? (
        <>
          Supprimer le lot {code} ? Les articles restent, sans lot.
          <Button
            type="button"
            variant="danger"
            className="h-8"
            disabled={pending}
            onClick={() =>
              start(async () => {
                await deleteLot(lotId);
                router.refresh();
              })
            }
          >
            Oui
          </Button>
          <Button type="button" variant="ghost" className="h-8" onClick={() => setConfirm(false)}>
            Non
          </Button>
        </>
      ) : (
        <Button type="button" variant="ghost" className="h-8" onClick={() => setConfirm(true)}>
          Supprimer le lot
        </Button>
      )}
      {msg ? <span className="text-subtle">{msg}</span> : null}
    </span>
  );
}

export function RemoveFromLot({ itemId }: { itemId: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      disabled={pending}
      title="Retirer du lot"
      className="text-xs text-subtle hover:text-ink"
      onClick={() =>
        start(async () => {
          await removeItemFromLot(itemId);
          router.refresh();
        })
      }
    >
      ✕
    </button>
  );
}
