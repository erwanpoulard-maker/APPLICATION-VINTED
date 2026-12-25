"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { utiliserRemise, type RemiseState } from "./actions";

export function RemiseForm({ initial = "" }: { initial?: string }) {
  const [state, action, pending] = useActionState<RemiseState, FormData>(utiliserRemise, {});
  if (state.percent)
    return <p className="m-0 font-bold">{state.percent === 100 ? "C’est fait : votre accès est offert." : `C’est fait : ${state.percent} % de remise sur votre futur abonnement.`}</p>;
  return (
    <form action={action} className="flex flex-col items-start gap-3">
      <label className="flex w-full max-w-md flex-col gap-1.5 text-sm font-bold">
        Lien de remise
        <input name="remise" required defaultValue={initial} autoComplete="off" placeholder="Collez ici le lien reçu" className="w-full bg-white text-ink" />
      </label>
      <Button type="submit" disabled={pending}>
        {pending ? "Vérification…" : "Utiliser ce lien"}
      </Button>
      {state.error ? <p className="m-0 border px-2 py-1 text-xs tone-orange">{state.error}</p> : null}
    </form>
  );
}
