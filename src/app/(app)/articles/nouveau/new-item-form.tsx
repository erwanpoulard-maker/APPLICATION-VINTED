"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { CONDITION_LABELS } from "@/lib/domain/status";
import { createItem, type FormState } from "../actions";

const INPUT =
  "h-[38px] w-full rounded-md border border-line-strong bg-surface px-3 text-sm text-ink outline-none transition-[border-color,box-shadow] focus:border-pin focus:shadow-[0_0_0_3px_rgb(14_107_79/0.15)]";

function Field({ label, children, hint }: { label: string; children: React.ReactNode; hint?: string }) {
  return (
    <label className="flex flex-col gap-1.5 text-[13px] font-[550]">
      {label}
      {children}
      {hint ? <span className="text-xs font-normal text-subtle">{hint}</span> : null}
    </label>
  );
}

export function NewItemForm({ categories }: { categories: { id: string; name: string }[] }) {
  const [state, action, pending] = useActionState<FormState, FormData>(createItem, {});

  return (
    <form action={action} className="flex max-w-3xl flex-col gap-5 rounded-lg border border-line bg-surface p-6">
      <Field label="Titre court">
        <input name="title" required autoFocus placeholder="Sweat gris Nike" className={INPUT} />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Catégorie">
          <select name="category_id" className={INPUT} defaultValue="">
            <option value="">À choisir plus tard</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Marque">
          <input name="brand" placeholder="Nike" className={INPUT} />
        </Field>
        <Field label="Taille">
          <input name="size" placeholder="M" className={INPUT} />
        </Field>
        <Field label="Couleur">
          <input name="color" placeholder="Gris chiné" className={INPUT} />
        </Field>
        <Field label="État">
          <select name="condition" className={INPUT} defaultValue="">
            <option value="">À préciser</option>
            {Object.entries(CONDITION_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Emplacement" hint="Bac, étagère…">
          <input name="storage_location" placeholder="Bac B" className={INPUT} />
        </Field>
        <Field label="Prix d’achat">
          <input name="purchase_price" inputMode="decimal" placeholder="4,00 €" className={INPUT} />
        </Field>
        <Field label="Prix envisagé">
          <input name="price" inputMode="decimal" placeholder="22,00 €" className={INPUT} />
        </Field>
      </div>
      <Field label="Notes">
        <textarea name="notes" rows={3} className={`${INPUT} h-auto py-2`} />
      </Field>
      {state.error ? (
        <p role="alert" className="m-0 rounded-md border border-warn-line bg-warn-soft px-3 py-2 text-sm text-warn-ink">
          {state.error}
        </p>
      ) : null}
      <div className="flex gap-2">
        <Button type="submit" variant="primary" disabled={pending}>
          {pending ? "Création…" : "Créer l’article"}
        </Button>
      </div>
    </form>
  );
}
