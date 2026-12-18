"use client";

import { useActionState, useState } from "react";
import { Button } from "@/components/ui/button";
import { createShop, type ShopFormState } from "@/app/(app)/boutiques/actions";
import { suggestPrefix } from "@/lib/shops/prefix";

const INPUT =
  "h-[38px] min-w-0 rounded-md border border-line-strong bg-surface px-3 text-sm text-ink outline-none focus:border-pin focus:shadow-[0_0_0_3px_rgb(14_107_79/0.15)]";

/**
 * Nouvelle boutique : on tape un prénom, c'est tout. La lettre des numéros est proposée
 * toute seule (Maman → M-0001) et reste modifiable d'un clic.
 */
export function NewShopForm({ used, autoFocus = false }: { used: string[]; autoFocus?: boolean }) {
  const [state, action, pending] = useActionState<ShopFormState, FormData>(createShop, {});
  const [name, setName] = useState("");
  const [custom, setCustom] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const prefix = custom ?? (name.trim() ? suggestPrefix(name, used) : "");
  return (
    <form action={action} className="flex flex-col gap-2">
      <label className="flex flex-col gap-1 text-[13px] font-[550]">
        À qui est cette boutique ?
        <input
          name="name"
          required
          maxLength={40}
          autoFocus={autoFocus}
          autoComplete="off"
          placeholder="Prénom, par exemple Maman"
          value={name}
          onChange={(e) => setName(e.target.value)}
          className={INPUT}
        />
      </label>
      <input type="hidden" name="prefix" value={prefix} />
      {prefix ? (
        <p className="m-0 flex flex-wrap items-center gap-1.5 text-xs text-subtle">
          Ses articles seront numérotés
          {editing ? (
            <input
              aria-label="Lettre des numéros"
              maxLength={3}
              value={prefix}
              onChange={(e) => setCustom(e.target.value.toUpperCase().replace(/[^A-Z]/g, ""))}
              className="h-6 w-12 rounded border border-line-strong px-1 font-mono text-xs uppercase"
            />
          ) : (
            <span className="font-mono font-[600] text-ink">{prefix}-0001</span>
          )}
          {editing ? null : (
            <button type="button" onClick={() => setEditing(true)} className="cursor-pointer border-0 bg-transparent p-0 text-xs text-subtle underline">
              changer la lettre
            </button>
          )}
        </p>
      ) : null}
      <Button type="submit" variant="primary" disabled={pending || !name.trim()}>
        {pending ? "Création…" : name.trim() ? `Créer la boutique de ${name.trim()}` : "Créer la boutique"}
      </Button>
      {state.error ? <p className="m-0 rounded-sm border px-2 py-1 text-xs tone-orange">{state.error}</p> : null}
    </form>
  );
}
