"use client";

import { useState, useTransition } from "react";
import { moveItemToShop, switchShop } from "@/app/(app)/boutiques/actions";

type Target = { id: string; name: string; prefix: string };

/**
 * « Boutique : Mon atelier · changer » sous le numéro de l'article.
 * Un clic sur une autre boutique : l'article y part avec ses photos, mesures, prix et ventes.
 */
export function MoveToShop({ itemId, current, others }: { itemId: string; current: string; others: Target[] }) {
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  const [done, setDone] = useState<{ code: string; target: Target } | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (done)
    return (
      <span className="flex flex-wrap items-center gap-2 rounded-md bg-[#e4f3ea] px-2.5 py-1.5 text-[13px] text-[#14432f]">
        ✓ Déplacé dans la boutique de {done.target.name}, sous le n° <b className="font-mono">{done.code}</b>.
        <form action={switchShop}>
          <input type="hidden" name="shop" value={done.target.id} />
          <input type="hidden" name="back" value={`/articles/${done.code}`} />
          <button type="submit" className="cursor-pointer rounded-full border border-[#1f5a44] bg-white px-2.5 py-0.5 text-[12.5px] font-[600] text-[#14432f]">
            L’ouvrir chez {done.target.name}
          </button>
        </form>
      </span>
    );

  return (
    <span className="flex flex-wrap items-center gap-1.5 text-[13px] text-subtle">
      Boutique : <b className="font-[600] text-ink">{current}</b>
      {open ? (
        <>
          <span>→ déplacer vers</span>
          {others.map((t) => (
            <button
              key={t.id}
              type="button"
              disabled={pending}
              onClick={() =>
                start(async () => {
                  const r = await moveItemToShop(itemId, t.id);
                  if (r.code) setDone({ code: r.code, target: t });
                  else setError(r.error ?? "Déplacement impossible.");
                })
              }
              className="cursor-pointer rounded-full border border-line-strong bg-surface px-2.5 py-0.5 text-[12.5px] font-[600] text-ink hover:bg-sunken disabled:opacity-50"
            >
              {t.name}
            </button>
          ))}
          <button type="button" onClick={() => setOpen(false)} className="cursor-pointer border-0 bg-transparent p-0 text-xs underline">
            annuler
          </button>
          {pending ? <span>Déplacement…</span> : null}
        </>
      ) : (
        <button type="button" onClick={() => setOpen(true)} className="cursor-pointer border-0 bg-transparent p-0 text-xs underline">
          pas la bonne boutique ?
        </button>
      )}
      {error ? <span className="text-warn-ink">{error}</span> : null}
    </span>
  );
}
