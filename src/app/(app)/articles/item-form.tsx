"use client";

import { useActionState, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { Button, ButtonLink } from "@/components/ui/button";
import { CONDITION_LABELS } from "@/lib/domain/status";
import { childrenOf, matchSize, MEASURE_LABELS, resolveCategory, sizesFor } from "@/lib/catalog/vinted";
import { itemTemplateValues, renderTemplate } from "@/lib/text/templates";
import { proposeFromPhotos } from "./ai-actions";
import { COLORS, MATERIALS } from "@/lib/catalog/attributes";
import { saveItem, type FormState } from "./actions";
import { PriceFields } from "./price-fields";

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
  targetPrice?: string | null;
  floorPrice?: string | null;
  notes?: string | null;
  presentation?: string | null;
  description?: string | null;
  /** Texte écrit par le modèle, affiché tel quel : s'il n'est pas retouché, la description reste automatique. */
  descriptionAuto?: string | null;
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

export function ItemForm({
  initial = {},
  descriptionTemplate,
  hasPhotos = false,
  returnTo,
  minMarginCents = 0,
}: {
  initial?: ItemFormValues;
  /** Modèle de description du compte (réglages). */
  descriptionTemplate: string;
  hasPhotos?: boolean;
  /** Page où revenir après l'enregistrement (ex. la liste avec l'article ouvert). */
  returnTo?: string;
  /** Marge minimale par article (réglages), pour le prix plancher. */
  minMarginCents?: number;
}) {
  const [state, action, pending] = useActionState<FormState, FormData>(saveItem, {});
  const formRef = useRef<HTMLFormElement>(null);
  const [description, setDescription] = useState(initial.description ?? "");
  const [ai, setAi] = useState<{ running: boolean; message?: string; title?: string }>({ running: false });
  const [chain, setChain] = useState<string[]>(() => chainOf(initial.categoryKey));
  const categoryKey = chain.at(-1) ?? null;
  const category = resolveCategory(categoryKey);
  const sizes = sizesFor(categoryKey);
  const [size, setSize] = useState(initial.size ?? "");
  const [sizeOther, setSizeOther] = useState(() => !!initial.size && sizes.length > 0 && !sizes.includes(initial.size));

  /** Réécrit la description à partir du modèle et de ce qui est saisi dans la fiche. */
  const regenerate = () => {
    const form = formRef.current;
    if (!form) return;
    const fd = new FormData(form);
    const get = (k: string) => {
      const v = fd.get(k);
      return typeof v === "string" && v.trim() ? v.trim() : null;
    };
    const cat = resolveCategory(get("category_key"));
    const measures = (cat?.measures ?? []).flatMap((m) => {
      const v = Number((get(`measure_${m}`) ?? "").replace(",", "."));
      return Number.isFinite(v) && v > 0 ? [{ label: MEASURE_LABELS[m], valueCm: v }] : [];
    });
    const condition = get("condition");
    setDescription(
      renderTemplate(
        descriptionTemplate,
        itemTemplateValues({
          title: get("title"),
          type: cat?.labels.at(-1),
          brand: get("brand"),
          color: get("color"),
          size: get("size"),
          material: get("material"),
          conditionLabel: condition && condition in CONDITION_LABELS ? CONDITION_LABELS[condition as keyof typeof CONDITION_LABELS] : null,
          defects: (get("defects") ?? "").split("\n").map((d) => d.trim()).filter(Boolean),
          measures,
          presentation: get("presentation"),
        }),
      ),
    );
  };

  /** L'IA relit les photos : elle complète les champs vides et propose titre et présentation. */
  const askAi = async () => {
    if (!initial.itemId) return;
    setAi({ running: true });
    const { proposal, error } = await proposeFromPhotos(initial.itemId);
    if (!proposal) {
      setAi({ running: false, message: error });
      return;
    }
    const form = formRef.current!;
    const field = (name: string) => form.elements.namedItem(name) as HTMLInputElement | HTMLTextAreaElement | null;
    const fill = (name: string, value: string | null) => {
      const el = field(name);
      if (el && value && !el.value.trim()) el.value = value;
    };
    flushSync(() => {
      const key = chain.at(-1) ?? proposal.categoryKey;
      if (!chain.length && proposal.categoryKey) setChain(chainOf(proposal.categoryKey));
      if (!size && proposal.size) {
        const matched = matchSize(key, proposal.size);
        setSize(matched ?? proposal.size);
        setSizeOther(!matched && sizesFor(key).length > 0);
      }
    });
    fill("brand", proposal.brand);
    fill("color", proposal.color);
    fill("material", proposal.material);
    fill("defects", proposal.defects.join("\n"));
    fill("presentation", proposal.details);
    const titleEl = field("title");
    const titleDiffers = !!titleEl?.value.trim() && titleEl.value.trim() !== proposal.title;
    fill("title", proposal.title);
    regenerate();
    setAi({ running: false, title: titleDiffers ? proposal.title : undefined, message: "Fiche complétée d’après les photos : vérifiez avant d’enregistrer." });
  };

  // Un sélecteur par niveau, tant que la catégorie choisie a des sous-catégories.
  const levels: { parent: string | null; value: string }[] = [];
  for (let i = 0; i <= chain.length; i++) {
    const parent = i === 0 ? null : chain[i - 1];
    if (childrenOf(parent).length === 0) break;
    levels.push({ parent, value: chain[i] ?? "" });
  }

  return (
    <form ref={formRef} action={action} className="flex max-w-3xl flex-col gap-5 rounded-lg border border-line bg-surface p-6">
      {initial.itemId ? <input type="hidden" name="item_id" value={initial.itemId} /> : null}
      <input type="hidden" name="category_key" value={categoryKey ?? ""} />
      {returnTo ? <input type="hidden" name="retour" value={returnTo} /> : null}
      {initial.descriptionAuto ? <input type="hidden" name="description_auto" value={initial.descriptionAuto} /> : null}

      {initial.itemId && hasPhotos ? (
        <div className="flex flex-wrap items-center gap-3 rounded-md border border-pin/30 bg-pin-soft px-3 py-2.5">
          <Button type="button" onClick={() => void askAi()} disabled={ai.running}>
            {ai.running ? "Analyse des photos…" : "✨ Remplir avec l’IA d’après les photos"}
          </Button>
          <span className="text-xs text-muted">
            {ai.message ?? "Complète les champs vides (marque, couleur, matière…) et propose un titre et une présentation."}
          </span>
          {ai.title ? (
            <span className="flex w-full flex-wrap items-center gap-2 text-sm">
              Titre proposé : <strong>{ai.title}</strong>
              <Button
                type="button"
                variant="ghost"
                onClick={() => {
                  const el = formRef.current?.elements.namedItem("title") as HTMLInputElement | null;
                  if (el) el.value = ai.title!;
                  setAi((a) => ({ ...a, title: undefined }));
                  regenerate();
                }}
              >
                Utiliser ce titre
              </Button>
            </span>
          ) : null}
        </div>
      ) : null}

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

      <Field label="Titre" hint="Repris dans l’annonce (la taille s’ajoute toute seule). Laissé vide, la catégorie sert de titre.">
        <input name="title" defaultValue={initial.title ?? ""} placeholder="Sweat à capuche Nike gris logo brodé" className={INPUT} />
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
        <PriceFields
          minMarginCents={minMarginCents}
          initial={{ purchase: initial.purchasePrice, price: initial.price, target: initial.targetPrice, floor: initial.floorPrice }}
        />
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
      <Field label="Phrase de présentation" hint="Une phrase simple sur le vêtement, reprise en haut de la description. Proposée par l’IA, modifiable.">
        <textarea
          name="presentation"
          rows={2}
          defaultValue={initial.presentation ?? ""}
          placeholder="Joli pull col zippé, confortable et facile à porter au quotidien."
          className={`${INPUT} h-auto py-2`}
        />
      </Field>

      <div className="flex flex-col gap-1.5">
        <div className="flex flex-wrap items-center gap-2">
          <label htmlFor="description" className="text-[13px] font-[550]">
            Description de l’annonce
          </label>
          <Button type="button" variant="ghost" className="ml-auto" onClick={() => regenerate()}>
            ↻ Régénérer depuis le modèle
          </Button>
        </div>
        <textarea
          id="description"
          name="description"
          rows={12}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Laissée vide, la description est écrite automatiquement avec votre modèle (Réglages)."
          className={`${INPUT} h-auto py-2 leading-relaxed`}
        />
        <span className="text-xs text-subtle">
          Modifiable librement. « Régénérer » réécrit le texte avec la fiche ci-dessus et votre modèle : pensez-y après avoir changé la taille, les mesures ou
          l’état.
        </span>
      </div>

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
        {initial.code ? <ButtonLink href={returnTo ?? `/articles/${initial.code}`}>Annuler</ButtonLink> : null}
      </div>
    </form>
  );
}
