"use client";

import { useActionState, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Trait } from "@/components/ui/icons";
import { addItemsToLot, deleteLot, removeItemFromLot, saveLot, spreadLotCost, type FormState } from "./actions";

export function LotForm({ initial }: { initial?: { id: string; code: string; supplier: string | null; bought_at: string | null; cost: string; notes: string | null } }) {
  const [state, action, pending] = useActionState<FormState, FormData>(saveLot, {});
  return (
    <form action={action} className="flex flex-wrap items-end gap-x-4 gap-y-4 text-sm">
      <input type="hidden" name="id" value={initial?.id ?? ""} />
      <label className="flex flex-col gap-1.5 font-bold">
        Code
        <input name="code" defaultValue={initial?.code} placeholder="PRL1" className="w-24 uppercase" />
      </label>
      <label className="flex flex-col gap-1.5 font-bold">
        Fournisseur
        <input name="supplier" defaultValue={initial?.supplier ?? ""} placeholder="Grossiste, friperie…" className="w-44" />
      </label>
      <label className="flex flex-col gap-1.5 font-bold">
        Acheté le
        <input name="bought_at" type="date" defaultValue={initial?.bought_at ?? ""} />
      </label>
      <label className="flex flex-col gap-1.5 font-bold">
        Prix total
        <input name="cost" inputMode="decimal" defaultValue={initial?.cost ?? ""} placeholder="120 €" className="w-24" />
      </label>
      <label className="flex flex-col gap-1.5 font-bold">
        Note
        <input name="notes" defaultValue={initial?.notes ?? ""} placeholder="40 pièces, grade A" className="w-48" />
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
      <input name="numbers" placeholder="A-0010 à A-0040, A-0045" aria-label="Numéros des articles" className="w-64" />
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
          <Button type="button" variant="ghost" onClick={() => setConfirm(false)}>
            Non
          </Button>
        </>
      ) : (
        <Button type="button" variant="ghost" onClick={() => setConfirm(true)}>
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
      aria-label="Retirer du lot"
      className="grid size-10 place-items-center text-subtle hover:text-ink"
      onClick={() =>
        start(async () => {
          await removeItemFromLot(itemId);
          router.refresh();
        })
      }
    >
      <Trait name="fermer" size={18} />
    </button>
  );
}
