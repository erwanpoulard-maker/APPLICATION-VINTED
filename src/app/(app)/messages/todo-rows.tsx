"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { CopyBlock } from "../articles/[code]/copy-block";
import { aftersaleAct, closeFollowup } from "./actions";

function useAct() {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const run = (fn: () => Promise<{ error?: string }>) =>
    start(async () => {
      setError(null);
      const r = await fn();
      if (r.error) setError(r.error);
      else router.refresh();
    });
  return { pending, error, run };
}

export function FollowupRow(p: { id: string; code: string | null; title: string | null; buyer: string | null; offer: string | null; message: string }) {
  const { pending, error, run } = useAct();
  return (
    <li className="flex flex-col gap-2 border-b border-line py-3 last:border-0">
      <span className="text-sm">
        {p.code ? (
          <Link href={`/articles/${p.code}`} className="font-[550]">
            {p.title ?? p.code}
          </Link>
        ) : (
          "Article non précisé"
        )}
        <span className="text-subtle">
          {p.buyer ? ` · ${p.buyer}` : ""}
          {p.offer ? ` · offre de ${p.offer}` : ""}
        </span>
      </span>
      <CopyBlock label="Relance à copier" text={p.message} multiline />
      <span className="flex flex-wrap gap-2">
        <Button type="button" variant="primary" className="h-8" disabled={pending} onClick={() => run(() => closeFollowup(p.id, "fait"))}>
          Relancé ✓
        </Button>
        <Button type="button" variant="ghost" className="h-8" disabled={pending} onClick={() => run(() => closeFollowup(p.id, "annule"))}>
          Plus la peine
        </Button>
      </span>
      {error ? <span className="text-xs text-warn-ink">{error}</span> : null}
    </li>
  );
}

export function AftersaleItem(p: { itemId: string; code: string; title: string | null; step: string; label: string; message: string }) {
  const { pending, error, run } = useAct();
  return (
    <li className="flex flex-col gap-2 border-b border-line py-3 last:border-0">
      <span className="text-sm">
        <Link href={`/articles/${p.code}`} className="font-[550]">
          {p.title ?? p.code}
        </Link>
        <span className="text-subtle"> · {p.label}</span>
      </span>
      <CopyBlock label="Message à copier" text={p.message} multiline />
      <span className="flex flex-wrap gap-2">
        <Button type="button" variant="primary" className="h-8" disabled={pending} onClick={() => run(() => aftersaleAct(p.itemId, p.step, "fait"))}>
          Envoyé ✓
        </Button>
        <Button type="button" variant="ghost" className="h-8" disabled={pending} onClick={() => run(() => aftersaleAct(p.itemId, p.step, "fait"))}>
          Passer
        </Button>
        <Button type="button" variant="ghost" className="h-8" disabled={pending} onClick={() => run(() => aftersaleAct(p.itemId, p.step, "litige"))}>
          Litige en cours
        </Button>
      </span>
      {error ? <span className="text-xs text-warn-ink">{error}</span> : null}
    </li>
  );
}
