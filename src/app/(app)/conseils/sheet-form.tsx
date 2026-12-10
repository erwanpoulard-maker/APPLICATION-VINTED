"use client";

import { useActionState, useState } from "react";
import { SheetBody } from "@/components/advice/sheet-body";
import { Button, ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ADVICE_THEMES } from "@/lib/advice/themes";
import { saveSheet, type SheetFormState } from "./actions";

const INPUT =
  "h-[38px] w-full rounded-md border border-line-strong bg-surface px-3 text-sm text-ink outline-none focus:border-pin focus:shadow-[0_0_0_3px_rgb(14_107_79/0.15)]";
const AREA = "w-full rounded-md border border-line-strong bg-surface px-3 py-2 text-sm leading-relaxed text-ink outline-none focus:border-pin";
const LABEL = "flex flex-col gap-1.5 text-[13px] font-[550]";

interface Initial {
  slug: string;
  theme: string;
  title: string;
  summary: string;
  body: string;
  tags: string[];
}

/** Formulaire d'une fiche, avec aperçu en direct. */
export function SheetForm({ initial }: { initial?: Initial }) {
  const [state, action, pending] = useActionState<SheetFormState, FormData>(saveSheet, {});
  const [body, setBody] = useState(initial?.body ?? "");

  return (
    <form action={action} className="grid gap-4 lg:grid-cols-2">
      <Card className="gap-3">
        {initial ? <input type="hidden" name="slug" value={initial.slug} /> : null}
        <label className={LABEL}>
          Titre
          <input name="title" defaultValue={initial?.title} required placeholder="Ex. : Repérer un vrai Levi’s 501" className={INPUT} />
        </label>
        <label className={LABEL}>
          Thème
          <select name="theme" defaultValue={initial?.theme ?? "prix"} className={INPUT}>
            {ADVICE_THEMES.map((t) => (
              <option key={t.key} value={t.key}>
                {t.label}
              </option>
            ))}
          </select>
        </label>
        <label className={LABEL}>
          L’essentiel en une phrase
          <input name="summary" defaultValue={initial?.summary} className={INPUT} />
        </label>
        <label className={LABEL}>
          Texte
          <textarea name="body" value={body} onChange={(e) => setBody(e.target.value)} rows={16} required className={AREA} />
          <span className="text-xs font-normal text-subtle">
            Une ligne vide entre deux paragraphes. « - » en début de ligne pour une liste, « ## » pour un intertitre, **mot** pour le gras.
          </span>
        </label>
        <label className={LABEL}>
          Mots-clés (séparés par des virgules)
          <input name="tags" defaultValue={initial?.tags.join(", ")} placeholder="pull, laine" className={INPUT} />
        </label>
        {state.error ? <p className="m-0 text-sm text-[#a1281b]">{state.error}</p> : null}
        <div className="flex gap-2">
          <Button type="submit" variant="primary" disabled={pending}>
            {pending ? "Enregistrement…" : "Enregistrer"}
          </Button>
          <ButtonLink href={initial ? `/conseils/${initial.slug}` : "/conseils"} variant="ghost">
            Annuler
          </ButtonLink>
        </div>
      </Card>
      <Card className="gap-3">
        <span className="text-[13px] font-[550] text-subtle">Aperçu</span>
        {body.trim() ? <SheetBody body={body} /> : <p className="m-0 text-sm text-subtle">Le texte s’affichera ici.</p>}
      </Card>
    </form>
  );
}
