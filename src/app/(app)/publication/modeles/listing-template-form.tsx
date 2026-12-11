"use client";

import { useActionState, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import type { ListingTemplate } from "@/lib/domain/listing-templates";
import { itemTemplateValues, renderTemplate, TEMPLATE_FIELDS } from "@/lib/text/templates";
import { CategoryPicker } from "../../articles/category-picker";
import { deleteListingTemplate, saveListingTemplate, type FormState } from "../actions";

const EXAMPLE = itemTemplateValues({
  code: "A-0042",
  title: "Jean Levi's 501 coupe droite bleu brut",
  type: "Jeans coupe droite",
  brand: "Levi's",
  color: "Bleu",
  size: "W33/L34 - 42FR",
  material: "100 % coton",
  conditionLabel: "Très bon état",
  measures: [
    { label: "Tour de taille", valueCm: 42 },
    { label: "Entrejambe", valueCm: 84 },
  ],
});

const AREA = "w-full rounded-md border border-line-strong bg-surface px-3 py-2 font-mono text-[13px] leading-relaxed text-ink outline-none focus:border-pin";

export function ListingTemplateForm({ initial }: { initial: ListingTemplate }) {
  const router = useRouter();
  const [name, setName] = useState(initial.name);
  const [category, setCategory] = useState<string | null>(initial.category_key);
  const [state, action, pending] = useActionState<FormState & { id?: string }, FormData>(async (prev, fd) => {
    const r = await saveListingTemplate(prev, fd);
    if (r.saved && !initial.id) {
      setName("");
      setCategory(null);
    }
    return r;
  }, {});
  const [t, setT] = useState(initial.title_template);
  const [d, setD] = useState(initial.description_template);
  const [deleting, startDelete] = useTransition();
  const [confirm, setConfirm] = useState(false);
  const pickerId = `cat-${initial.id || "nouveau"}`;

  return (
    <form action={action} className="flex flex-col gap-4">
      <input type="hidden" name="id" value={initial.id} />
      <input type="hidden" name="category_key" value={category ?? ""} />
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="flex flex-col gap-3">
          <label className="flex flex-col gap-1.5 text-[13px] font-[550]">
            Nom du modèle
            <input name="name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Jean Levi’s" className={`${AREA} h-[38px] py-0 font-sans`} />
          </label>
          <div className="flex flex-col gap-1.5 text-[13px] font-[550]">
            <span className="flex items-center gap-2">
              Catégorie liée (facultatif)
              {category ? (
                <button type="button" onClick={() => setCategory(null)} className="text-xs font-normal text-subtle underline">
                  aucune
                </button>
              ) : null}
            </span>
            <CategoryPicker value={category} onChange={setCategory} id={pickerId} compact />
          </div>
          <label className="flex flex-col gap-1.5 text-[13px] font-[550]">
            Titre
            <input name="title_template" value={t} onChange={(e) => setT(e.target.value)} className={`${AREA} h-[38px] py-0`} />
          </label>
          <label className="flex flex-col gap-1.5 text-[13px] font-[550]">
            Description
            <textarea name="description_template" value={d} onChange={(e) => setD(e.target.value)} rows={14} className={AREA} />
          </label>
        </div>
        <div className="flex flex-col gap-1.5">
          <span className="text-[13px] font-[550]">Aperçu sur un exemple</span>
          <div className="rounded-md border border-line bg-sunken px-3 py-2 text-sm">
            <p className="m-0 font-[550]">{renderTemplate(t, EXAMPLE)}</p>
            <hr className="my-2 border-line" />
            <p className="m-0 whitespace-pre-line">{renderTemplate(d, EXAMPLE)}</p>
          </div>
          <details className="mt-2 text-xs text-subtle" open={!initial.id}>
            <summary className="cursor-pointer font-[550]">Trous disponibles</summary>
            <ul className="m-0 mt-2 flex list-none flex-col gap-1 p-0">
              {TEMPLATE_FIELDS.map((f) => (
                <li key={f.key}>
                  <code className="text-ink">{`{${f.key}}`}</code> · {f.label}
                </li>
              ))}
              <li className="mt-1">
                <code className="text-ink">{"{mesures?📏 Mesures à plat :}"}</code> · écrit le texte seulement si le champ est rempli.
              </li>
            </ul>
          </details>
        </div>
      </div>
      {state.error ? (
        <p role="alert" className="m-0 rounded-md border border-warn-line bg-warn-soft px-3 py-2 text-sm text-warn-ink">
          {state.error}
        </p>
      ) : null}
      <div className="flex flex-wrap items-center gap-2">
        <Button type="submit" variant="primary" disabled={pending}>
          {pending ? "Enregistrement…" : initial.id ? "Enregistrer" : "Créer le modèle"}
        </Button>
        {state.saved && !pending ? <span className="text-sm text-pin-ink">Enregistré.</span> : null}
        {initial.id ? (
          confirm ? (
            <span className="ml-auto flex items-center gap-2 text-sm">
              Supprimer « {initial.name} » ? Les fiches qui l’utilisaient repassent en automatique.
              <Button
                type="button"
                variant="danger"
                disabled={deleting}
                onClick={() =>
                  startDelete(async () => {
                    await deleteListingTemplate(initial.id);
                    router.refresh();
                  })
                }
              >
                Oui, supprimer
              </Button>
              <Button type="button" variant="ghost" onClick={() => setConfirm(false)}>
                Annuler
              </Button>
            </span>
          ) : (
            <Button type="button" variant="ghost" className="ml-auto" onClick={() => setConfirm(true)}>
              Supprimer
            </Button>
          )
        ) : null}
      </div>
    </form>
  );
}
