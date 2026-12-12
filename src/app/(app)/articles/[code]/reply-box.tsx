"use client";

import { useActionState, useState } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/components/ui/cn";
import { addFollowup, countReply, type FormState } from "../../messages/actions";
import { CopyBlock } from "./copy-block";
import { QuickReply } from "../../messages/quick-reply";
import type { ReplyContext } from "@/lib/domain/reply-context";

interface Reply {
  key: string;
  label: string;
  text: string;
}

/**
 * Répondre à un acheteur : on choisit la question, la réponse est remplie
 * avec la fiche, on la copie et on l'envoie soi-même sur Vinted.
 */
export function ReplyBox({ itemId, replies, context }: { itemId: string; replies: Reply[]; context: ReplyContext }) {
  const [key, setKey] = useState<string | null>(null);
  const [sold, setSold] = useState<string | null>(null);
  const [state, action, pending] = useActionState<FormState, FormData>(addFollowup, {});
  const current = replies.find((r) => r.key === key);

  return (
    <div className="flex flex-col gap-3">
      <QuickReply fixed={context} />
      <span className="text-xs font-[550] text-subtle">Ou choisissez directement la question :</span>
      <div className="flex flex-wrap gap-1.5">
        {replies.map((r) => (
          <button
            key={r.key}
            type="button"
            onClick={() => setKey(r.key === key ? null : r.key)}
            className={cn(
              "rounded-full border px-2.5 py-1 text-xs font-[550] transition-colors",
              r.key === key ? "border-pin bg-pin-soft text-pin-ink" : "border-line-strong bg-surface text-muted hover:bg-sunken",
            )}
          >
            {r.label}
          </button>
        ))}
      </div>
      {current ? (
        <div className="flex flex-col gap-1.5">
          <CopyBlock label="Réponse à copier dans Vinted" text={current.text} multiline onCopy={() => void countReply(current.key, "use")} />
          <button
            type="button"
            disabled={sold === current.key}
            onClick={() => {
              setSold(current.key);
              void countReply(current.key, "sale");
            }}
            className="self-start text-xs text-subtle underline disabled:no-underline disabled:opacity-70"
          >
            {sold === current.key ? "Noté : cette réponse a mené à une vente" : "Cette réponse a mené à une vente"}
          </button>
        </div>
      ) : null}

      <details className="text-sm">
        <summary className="cursor-pointer text-xs font-[550] text-subtle">J’ai fait une offre : me rappeler de relancer</summary>
        <form action={action} className="mt-2 flex flex-wrap items-center gap-2">
          <input type="hidden" name="item_id" value={itemId} />
          <input name="buyer" placeholder="Pseudo de l’acheteur" aria-label="Pseudo de l’acheteur" className="h-8 w-40 rounded-md border border-line-strong bg-surface px-2 text-sm" />
          <input name="offer" inputMode="decimal" placeholder="Offre, €" aria-label="Montant de l’offre" className="h-8 w-24 rounded-md border border-line-strong bg-surface px-2 text-sm" />
          <select name="hours" defaultValue="24" aria-label="Délai" className="h-8 rounded-md border border-line-strong bg-surface px-2 text-sm">
            <option value="24">dans 24 h</option>
            <option value="48">dans 48 h</option>
            <option value="72">dans 3 jours</option>
          </select>
          <Button type="submit" disabled={pending} className="h-8">
            {pending ? "…" : "Me le rappeler"}
          </Button>
          {state.saved && !pending ? <span className="text-xs text-pin-ink">C’est noté : il apparaîtra dans « Messages ».</span> : null}
          {state.error ? <span className="text-xs text-warn-ink">{state.error}</span> : null}
        </form>
      </details>
    </div>
  );
}
