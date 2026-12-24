"use client";

import { useState, useTransition } from "react";
import { moveItemToShop, switchShop } from "@/app/(app)/boutiques/actions";

type Target = { id: string; name: string; prefix: string };

/**
 * « Boutique : Boutique 1 · changer » sous le numéro de l'article.
 * Un clic sur une autre boutique : l'article y part avec ses photos, mesures, prix et ventes.
 */
export function MoveToShop({ itemId, current, others }: { itemId: string; current: string; others: Target[] }) {
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  const [done, setDone] = useState<{ code: string; target: Target } | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (done)
    return (
      <span className="flex flex-wrap items-center gap-2 bg-ciel px-2.5 py-1.5 text-sm text-ink">
        Déplacé dans la boutique de {done.target.name}, sous le n° <b>{done.code}</b>.
        <form action={switchShop}>
          <input type="hidden" name="shop" value={done.target.id} />
          <input type="hidden" name="back" value={`/articles/${done.code}`} />
          <button type="submit" className="rv-lien">
            L’ouvrir chez {done.target.name}
          </button>
        </form>
      </span>
    );

  return (
    <span className="flex flex-wrap items-center gap-2.5 text-sm">
      Boutique : <b className="font-bold">{current}</b>
      {open ? (
        <>
          <span>Déplacer vers</span>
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
              className="rv-outil no-underline"
            >
              {t.name}
            </button>
          ))}
          <button type="button" onClick={() => setOpen(false)} className="rv-lien">
            Annuler
          </button>
          {pending ? <span>Déplacement…</span> : null}
        </>
      ) : (
        <button type="button" onClick={() => setOpen(true)} className="rv-lien">
          Pas la bonne ?
        </button>
      )}
      {error ? <span className="text-warn-ink">{error}</span> : null}
    </span>
  );
}
