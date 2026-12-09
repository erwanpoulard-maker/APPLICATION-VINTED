"use client";

import { useActionState, useState } from "react";
import { Button, ButtonLink } from "@/components/ui/button";
import { CONDITION_LABELS } from "@/lib/domain/status";
import { childrenOf, MEASURE_LABELS, resolveCategory, sizesFor } from "@/lib/catalog/vinted";
import { COLORS, MATERIALS } from "@/lib/catalog/attributes";
import { saveItem, type FormState } from "./actions";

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

export interface ItemFormValues {
  itemId?: string;
  code?: string;
  title?: string | null;
  categoryKey?: string | null;
  size?: string | null;
  brand?: string | null;
  color?: string | null;
  material?: string | null;
  condition?: string | null;
  storageLocation?: string | null;
  purchasePrice?: string | null;
  price?: string | null;
  notes?: string | null;
  defects?: string[];
  measures?: Record<string, number>;
}

/** Chaîne des clés du rayon jusqu'à la catégorie choisie (f → f.vet → f.vet.hauts → …). */
function chainOf(key: string | null | undefined): string[] {
  if (!key || !resolveCategory(key)) return [];
  const parts = key.split(".");
  return parts.map((_, i) => parts.slice(0, i + 1).join(".")).filter((k) => resolveCategory(k));
}

const OTHER = "__autre__";

export function ItemForm({ initial = {} }: { initial?: ItemFormValues }) {
  const [state, action, pending] = useActionState<FormState, FormData>(saveItem, {});
  const [chain, setChain] = useState<string[]>(() => chainOf(initial.categoryKey));
  const categoryKey = chain.at(-1) ?? null;
  const category = resolveCategory(categoryKey);
  const sizes = sizesFor(categoryKey);
  const [size, setSize] = useState(initial.size ?? "");
  const [sizeOther, setSizeOther] = useState(() => !!initial.size && sizes.length > 0 && !sizes.includes(initial.size));

  // Un sélecteur par niveau, tant que la catégorie choisie a des sous-catégories.
  const levels: { parent: string | null; value: string }[] = [];
  for (let i = 0; i <= chain.length; i++) {
    const parent = i === 0 ? null : chain[i - 1];
    if (childrenOf(parent).length === 0) break;
    levels.push({ parent, value: chain[i] ?? "" });
  }

  return (
    <form action={action} className="flex max-w-3xl flex-col gap-5 rounded-lg border border-line bg-surface p-6">
      {initial.itemId ? <input type="hidden" name="item_id" value={initial.itemId} /> : null}
      <input type="hidden" name="category_key" value={categoryKey ?? ""} />

      <fieldset className="m-0 flex flex-col gap-2 border-0 p-0">
        <legend className="mb-1.5 text-[13px] font-[550]">Catégorie Vinted</legend>
        <div className="flex flex-wrap gap-2">
          {levels.map((lvl, i) => (
            <select
              key={lvl.parent ?? "racine"}
              aria-label={i === 0 ? "Rayon" : `Catégorie niveau ${i + 1}`}
              value={lvl.value}
              onChange={(e) => {
                const next = chain.slice(0, i);
                if (e.target.value) next.push(e.target.value);
                setChain(next);
                setSizeOther(false);
              }}
              className={`${INPUT} w-auto min-w-[170px]`}
            >
              <option value="">{i === 0 ? "Rayon…" : "Choisir…"}</option>
              {childrenOf(lvl.parent).map((c) => (
                <option key={c.key} value={c.key}>
                  {c.label}
                </option>
              ))}
            </select>
          ))}
        </div>
        {category ? (
          <span className={`text-xs ${category.isLeaf ? "text-pin-ink" : "text-warn-ink"}`}>
            {category.path}
            {category.isLeaf ? "" : " · précisez si possible"}
          </span>
        ) : null}
      </fieldset>

      <Field label="Titre court" hint="Pour vous repérer. Laissé vide, la catégorie sert de titre.">
        <input name="title" defaultValue={initial.title ?? ""} placeholder="Sweat gris Nike" className={INPUT} />
      </Field>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Taille" hint={category?.sizes ? undefined : "Choisissez d’abord la catégorie pour avoir les tailles Vinted."}>
          {sizes.length > 0 && !sizeOther ? (
            <select
              name="size"
              value={sizes.includes(size) ? size : ""}
              onChange={(e) => {
                if (e.target.value === OTHER) {
                  setSizeOther(true);
                  return;
                }
                setSize(e.target.value);
              }}
              className={INPUT}
            >
              <option value="">À choisir</option>
              {sizes.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
              <option value={OTHER}>Autre (saisie libre)…</option>
            </select>
          ) : (
            <input name="size" value={size} onChange={(e) => setSize(e.target.value)} placeholder="M" className={INPUT} />
          )}
        </Field>
        <Field label="Marque">
          <input name="brand" defaultValue={initial.brand ?? ""} placeholder="Nike" className={INPUT} />
        </Field>
        <Field label="Couleur">
          <input name="color" list="couleurs" defaultValue={initial.color ?? ""} placeholder="Gris" className={INPUT} />
        </Field>
        <Field label="Matière">
          <input name="material" list="matieres" defaultValue={initial.material ?? ""} placeholder="Coton" className={INPUT} />
        </Field>
        <Field label="État">
          <select name="condition" className={INPUT} defaultValue={initial.condition ?? ""}>
            <option value="">À préciser</option>
            {Object.entries(CONDITION_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Emplacement" hint="Bac, étagère…">
          <input name="storage_location" defaultValue={initial.storageLocation ?? ""} placeholder="Bac B" className={INPUT} />
        </Field>
        <Field label="Prix d’achat">
          <input name="purchase_price" inputMode="decimal" defaultValue={initial.purchasePrice ?? ""} placeholder="4,00 €" className={INPUT} />
        </Field>
        <Field label="Prix de vente">
          <input name="price" inputMode="decimal" defaultValue={initial.price ?? ""} placeholder="22,00 €" className={INPUT} />
        </Field>
      </div>

      {category?.measures.length ? (
        <fieldset className="m-0 flex flex-col gap-2 border-0 p-0">
          <legend className="mb-1.5 text-[13px] font-[550]">
            Mesures à plat, en cm <span className="font-normal text-subtle">· facultatives : remplies, elles s’ajoutent à la description</span>
          </legend>
          <div className="grid gap-3 sm:grid-cols-3">
            {category.measures.map((m) => (
              <Field key={m} label={MEASURE_LABELS[m]}>
                <input
                  name={`measure_${m}`}
                  inputMode="decimal"
                  defaultValue={initial.measures?.[m] != null ? String(initial.measures[m]).replace(".", ",") : ""}
                  placeholder="cm"
                  className={INPUT}
                />
              </Field>
            ))}
          </div>
        </fieldset>
      ) : null}

      <Field label="Défauts" hint="Un par ligne. Laissez vide si l’article n’a pas de défaut.">
        <textarea name="defects" rows={2} defaultValue={(initial.defects ?? []).join("\n")} className={`${INPUT} h-auto py-2`} />
      </Field>
      <Field label="Notes personnelles" hint="Jamais reprises dans l’annonce.">
        <textarea name="notes" rows={2} defaultValue={initial.notes ?? ""} className={`${INPUT} h-auto py-2`} />
      </Field>

      <datalist id="couleurs">
        {COLORS.map((c) => (
          <option key={c} value={c} />
        ))}
      </datalist>
      <datalist id="matieres">
        {MATERIALS.map((m) => (
          <option key={m} value={m} />
        ))}
      </datalist>

      {state.error ? (
        <p role="alert" className="m-0 rounded-md border border-warn-line bg-warn-soft px-3 py-2 text-sm text-warn-ink">
          {state.error}
        </p>
      ) : null}
      <div className="flex gap-2">
        <Button type="submit" variant="primary" disabled={pending}>
          {pending ? "Enregistrement…" : initial.itemId ? "Enregistrer" : "Créer l’article"}
        </Button>
        {initial.code ? <ButtonLink href={`/articles/${initial.code}`}>Annuler</ButtonLink> : null}
      </div>
    </form>
  );
}
