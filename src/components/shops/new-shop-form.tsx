"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { createShop, type ShopFormState } from "@/app/(app)/boutiques/actions";

/**
 * Nouvelle boutique en un clic, sans nom à taper : « Boutique 2 », « Boutique 3 »…
 * D'habitude inutile : elle se crée toute seule quand l'extension voit un nouveau compte Vinted.
 */
export function NewShopForm({ nextName }: { nextName: string }) {
  const [state, action, pending] = useActionState<ShopFormState, FormData>(createShop, {});
  return (
    <form action={action} className="flex flex-col gap-2">
      <Button type="submit" disabled={pending}>
        {pending ? "Création…" : `＋ Créer ${nextName} maintenant`}
      </Button>
      {state.error ? <p className="m-0 rounded-sm border px-2 py-1 text-xs tone-orange">{state.error}</p> : null}
    </form>
  );
}
