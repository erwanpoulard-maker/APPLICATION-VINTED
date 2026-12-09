"use client";

import { useActionState, useState } from "react";
import { Button } from "@/components/ui/button";
import { DEFAULT_DESCRIPTION_TEMPLATE, DEFAULT_TITLE_TEMPLATE, itemTemplateValues, renderTemplate, TEMPLATE_FIELDS } from "@/lib/text/templates";
import { saveTemplates, type TemplateFormState } from "./actions";

const EXAMPLE = itemTemplateValues({
  title: "T-shirt Bisbee vert",
  type: "T-shirts",
  brand: "Bisbee",
  color: "Vert",
  size: "M / 38 / 10",
  material: "100 % coton",
  conditionLabel: "Très bon état",
  measures: [
    { label: "Aisselle à aisselle", valueCm: 52 },
    { label: "Longueur", valueCm: 70 },
  ],
});

const AREA = "w-full rounded-md border border-line-strong bg-surface px-3 py-2 font-mono text-[13px] leading-relaxed text-ink outline-none focus:border-pin";

/** Modèles de titre et de description, avec aperçu en direct sur un exemple. */
export function TemplateEditor({ title, description }: { title: string; description: string }) {
  const [state, action, pending] = useActionState<TemplateFormState, FormData>(saveTemplates, {});
  const [t, setT] = useState(title);
  const [d, setD] = useState(description);
  const [withMeasures, setWithMeasures] = useState(true);
  const values = withMeasures ? EXAMPLE : { ...EXAMPLE, mesures: null };

  return (
    <form action={action} className="flex flex-col gap-4">
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="flex flex-col gap-3">
          <label className="flex flex-col gap-1.5 text-[13px] font-[550]">
            Titre de l’annonce
            <input name="titre" value={t} onChange={(e) => setT(e.target.value)} className={`${AREA} h-[38px] py-0`} />
          </label>
          <label className="flex flex-col gap-1.5 text-[13px] font-[550]">
            Description
            <textarea name="description" value={d} onChange={(e) => setD(e.target.value)} rows={16} className={AREA} />
          </label>
        </div>
        <div className="flex flex-col gap-1.5">
          <span className="flex items-center gap-3 text-[13px] font-[550]">
            Aperçu
            <label className="flex items-center gap-1.5 text-xs font-normal text-subtle">
              <input type="checkbox" checked={withMeasures} onChange={(e) => setWithMeasures(e.target.checked)} />
              avec des mesures saisies
            </label>
          </span>
          <div className="rounded-md border border-line bg-sunken px-3 py-2 text-sm">
            <p className="m-0 font-[550]">{renderTemplate(t, values)}</p>
            <hr className="my-2 border-line" />
            <p className="m-0 whitespace-pre-line">{renderTemplate(d, values)}</p>
          </div>
          <details className="mt-2 text-xs text-subtle">
            <summary className="cursor-pointer font-[550]">Champs disponibles</summary>
            <ul className="m-0 mt-2 flex list-none flex-col gap-1 p-0">
              {TEMPLATE_FIELDS.map((f) => (
                <li key={f.key}>
                  <code className="text-ink">{`{${f.key}}`}</code> · {f.label}
                </li>
              ))}
              <li className="mt-1">
                <code className="text-ink">{"{mesures?Dimensions :}"}</code> · écrit le texte seulement si le champ est rempli.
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
          {pending ? "Enregistrement…" : "Enregistrer les modèles"}
        </Button>
        <Button
          type="button"
          variant="ghost"
          onClick={() => {
            setT(DEFAULT_TITLE_TEMPLATE);
            setD(DEFAULT_DESCRIPTION_TEMPLATE);
          }}
        >
          Revenir au modèle par défaut
        </Button>
        {state.saved && !pending ? <span className="text-sm text-pin-ink">Enregistré.</span> : null}
      </div>
    </form>
  );
}
