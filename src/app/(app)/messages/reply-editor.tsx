"use client";

import { plural } from "@/lib/text/plural";
import { useActionState, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { resetReply, saveReply, type FormState } from "./actions";

const INPUT = "w-full rounded-md border border-line-strong bg-surface px-3 py-2 text-sm text-ink outline-none focus:border-pin";

export function ReplyEditor({ reply, uses, sales, custom, aftersale }: { reply: { key: string; label: string; body: string }; uses: number; sales: number; custom: boolean; aftersale: boolean }) {
  const router = useRouter();
  const [state, action, pending] = useActionState<FormState, FormData>(saveReply, {});
  const [resetting, start] = useTransition();
  const [open, setOpen] = useState(false);
  const isNew = !reply.key;

  return (
    <details open={open} onToggle={(e) => setOpen((e.target as HTMLDetailsElement).open)} className="rounded-md border border-line px-3 py-2">
      <summary className="flex cursor-pointer flex-wrap items-center gap-2 text-sm">
        <span className="font-[550]">{isNew ? "+ Nouvelle réponse" : reply.label}</span>
        {aftersale ? <span className="rounded-full bg-sunken px-2 text-[11px] text-subtle">après-vente</span> : null}
        {!isNew && uses > 0 ? (
          <span className="ml-auto text-xs text-subtle tabular-nums">
            copiée {uses} fois{sales ? ` · ${plural(sales, "vente(s)")}` : ""}
            {uses >= 5 ? ` · ${Math.round((sales / uses) * 100)} %` : ""}
          </span>
        ) : null}
      </summary>
      <form action={action} className="mt-2 flex flex-col gap-2">
        <input type="hidden" name="key" value={reply.key} />
        <input name="label" defaultValue={reply.label} placeholder="Question de l’acheteur (ex. « Vous livrez en main propre ? »)" aria-label="Nom de la réponse" className={INPUT} />
        <textarea name="body" defaultValue={reply.body} rows={4} aria-label="Texte de la réponse" className={`${INPUT} font-mono text-[13px]`} />
        <span className="flex flex-wrap items-center gap-2">
          <Button type="submit" variant="primary" disabled={pending} className="h-8">
            {pending ? "…" : "Enregistrer"}
          </Button>
          {!isNew && uses > 0 ? (
            <Button
              type="button"
              variant="ghost"
              className="h-8"
              disabled={resetting}
              onClick={() =>
                start(async () => {
                  await resetReply(reply.key);
                  router.refresh();
                })
              }
            >
              {custom ? "Supprimer" : "Revenir au texte d’origine"}
            </Button>
          ) : null}
          {state.saved && !pending ? <span className="text-xs text-pin-ink">Enregistré</span> : null}
          {state.error ? <span className="text-xs text-warn-ink">{state.error}</span> : null}
        </span>
      </form>
    </details>
  );
}
