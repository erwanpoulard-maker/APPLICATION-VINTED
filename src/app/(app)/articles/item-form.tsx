"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { CONDITION_LABELS } from "@/lib/domain/status";
import { chainOf, jeanSizeValue, matchSize, MEASURE_LABELS, parseJeanWritten, resolveCategory, sizeDisplay, sizesFor } from "@/lib/catalog/vinted";
import { JEANS_W_FR } from "@/lib/catalog/data/sizes";
import { itemTemplateValues, renderTemplate } from "@/lib/text/templates";
import { proposeFromPhotos } from "./ai-actions";
import { MATERIALS, vintedColor } from "@/lib/catalog/attributes";
import { ColorPicker } from "./color-picker";
import { CategoryPicker } from "./category-picker";
import { saveItem, type FormState } from "./actions";
import { PriceFields } from "./price-fields";

const INPUT = "w-full font-medium";

function Field({ label, children, hint }: { label: string; children: React.ReactNode; hint?: string }) {
  return (
    <label className="flex flex-col gap-1.5 text-sm font-bold">
      {label}
      {children}
      {hint ? <span className="text-xs font-normal text-subtle">{hint}</span> : null}
    </label>
  );
}

export interface ItemFormValues {
  itemId?: string;
  code?: string;
  /** Le numéro écrit sur le vêtement (« 1.15 »). */
  numero?: string | null;
  title?: string | null;
  categoryKey?: string | null;
  size?: string | null;
  brand?: string | null;
  color?: string | null;
  material?: string | null;
  condition?: string | null;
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

const OTHER = "__autre__";

/** Le numéro écrit sur le vêtement. Vendia en propose un, on le prend d'un clic ou on tape le sien. */
function Numero({ initial, idee }: { initial?: string | null; idee?: string | null }) {
  const [valeur, setValeur] = useState(initial ?? "");
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor="numero" className="text-sm font-bold">
        Numéro
      </label>
      <span className="flex flex-wrap items-center gap-2">
        <input id="numero" name="numero" value={valeur} onChange={(e) => setValeur(e.target.value)} maxLength={24} autoComplete="off" spellCheck={false} className="w-[150px] font-bold tabular-nums" />
        {idee && !valeur.trim() ? (
          <button type="button" className="rv-outil" onClick={() => setValeur(idee)}>
            Mettre {idee}
          </button>
        ) : null}
      </span>
      <span className="text-xs text-subtle">Celui que vous avez écrit sur le vêtement.</span>
    </div>
  );
}

export function ItemForm({
  initial = {},
  descriptionTemplate,
  hasPhotos = false,
  returnTo,
  minMarginCents = 0,
  nextCode,
  numero,
}: {
  initial?: ItemFormValues;
  /** Modèle de description du compte (réglages). */
  descriptionTemplate: string;
  hasPhotos?: boolean;
  /** Page où revenir après l'enregistrement (ex. la liste avec l'article ouvert). */
  returnTo?: string;
  /** Marge minimale par article (réglages), pour le prix plancher. */
  minMarginCents?: number;
  /** Article suivant : « Enregistrer et passer au suivant » enchaîne les fiches. */
  nextCode?: string | null;
  /** Numéro à proposer (null : rien à proposer) ; absent tant que la base n'a pas cette case. */
  numero?: { idee: string | null };
}) {
  const [state, action, pending] = useActionState<FormState, FormData>(saveItem, {});
  const formRef = useRef<HTMLFormElement>(null);
  const afterRef = useRef<HTMLInputElement>(null);

  // Ctrl+S (⌘S sur Mac) enregistre la fiche au lieu d'ouvrir « Enregistrer la page » du navigateur.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        if (afterRef.current) afterRef.current.value = "";
        formRef.current?.requestSubmit();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  const [description, setDescription] = useState(initial.description ?? "");
  // Tant que la description n'est pas retouchée à la main, elle reste automatique (suit les mesures, l'état…).
  const [descriptionAuto, setDescriptionAuto] = useState(!initial.itemId || !!initial.descriptionAuto);
  const [ai, setAi] = useState<{ running: boolean; message?: string; title?: string }>({ running: false });
  const [chain, setChain] = useState<string[]>(() => chainOf(initial.categoryKey));
  const categoryKey = chain.at(-1) ?? null;
  const category = resolveCategory(categoryKey);
  const sizes = sizesFor(categoryKey);
  const isJeans = category?.sizes === "jeans";
  const [size, setSize] = useState(initial.size ?? "");
  const [sizeOther, setSizeOther] = useState(() => !!initial.size && sizes.length > 0 && !sizes.includes(initial.size) && !parseJeanWritten(initial.size));
  const jean = isJeans && size ? parseJeanWritten(size) : null;
  const [color, setColor] = useState(initial.color ?? "");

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
    setDescriptionAuto(true);
    setDescription(
      renderTemplate(
        descriptionTemplate,
        itemTemplateValues({
          numero: get("numero"),
          title: get("title"),
          type: cat?.labels.at(-1),
          categoryKey: get("category_key"),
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
    if (!color.trim() && proposal.color) flushSync(() => setColor(vintedColor(proposal.color) ?? proposal.color!));
    fill("material", proposal.material);
    fill("defects", proposal.defects.join("\n"));
    fill("presentation", proposal.details);
    const titleEl = field("title");
    const titleDiffers = !!titleEl?.value.trim() && titleEl.value.trim() !== proposal.title;
    fill("title", proposal.title);
    regenerate();
    setAi({ running: false, title: titleDiffers ? proposal.title : undefined, message: "Fiche complétée d’après les photos : vérifiez avant d’enregistrer." });
  };

  return (
    <form ref={formRef} action={action} className="rv-fiche-form">
      {initial.itemId ? <input type="hidden" name="item_id" value={initial.itemId} /> : null}
      <input type="hidden" name="category_key" value={categoryKey ?? ""} />
      {returnTo ? <input type="hidden" name="retour" value={returnTo} /> : null}
      {nextCode ? <input ref={afterRef} type="hidden" name="suivant" defaultValue="" /> : null}
      {descriptionAuto ? <input type="hidden" name="description_is_auto" value="1" /> : null}

      {initial.itemId && hasPhotos ? (
        <div className="rv-lot">
          <Button type="button" onClick={() => void askAi()} disabled={ai.running}>
            {ai.running ? "Analyse des photos…" : "Remplir d’après les photos"}
          </Button>
          <span className="max-w-[34em] flex-[1_1_240px] text-sm">
            {ai.message ?? "L’IA complète les cases vides et propose un titre. Rien n’est enregistré avant votre clic."}
          </span>
          {ai.title ? (
            <span className="flex w-full flex-wrap items-center gap-2 text-sm">
              Titre proposé : <strong>{ai.title}</strong>
              <button
                type="button"
                className="rv-lien"
                onClick={() => {
                  const el = formRef.current?.elements.namedItem("title") as HTMLInputElement | null;
                  if (el) el.value = ai.title!;
                  setAi((a) => ({ ...a, title: undefined }));
                  regenerate();
                }}
              >
                Utiliser ce titre
              </button>
            </span>
          ) : null}
        </div>
      ) : null}

      <h2>L’article</h2>
      {numero ? <Numero initial={initial.numero} idee={numero.idee} /> : null}
      <fieldset className="m-0 flex flex-col gap-2 border-0 p-0">
        <legend className="mb-1.5 text-sm font-bold">Catégorie Vinted</legend>
        <CategoryPicker
          value={categoryKey}
          onChange={(key) => {
            setChain(chainOf(key));
            setSizeOther(false);
          }}
        />
      </fieldset>

      <Field label="Titre" hint="Repris dans l’annonce (la taille s’ajoute toute seule). Laissé vide, la catégorie sert de titre.">
        <input name="title" defaultValue={initial.title ?? ""} placeholder="Sweat à capuche Nike gris logo brodé" className={INPUT} />
      </Field>

      <div className="grid gap-x-6 gap-y-6 sm:grid-cols-2">
        <Field
          label="Taille"
          hint={
            category?.sizes
              ? isJeans
                ? "Comme sur Vinted (W | FR). Le L, s’il est connu, s’ajoute au titre."
                : undefined
              : "Choisissez d’abord Femme, Homme ou Enfant puis la catégorie : les tailles Vinted s’affichent."
          }
        >
          {isJeans && !sizeOther ? (
            <span className="flex gap-2">
              <input type="hidden" name="size" value={size} />
              <select
                aria-label="Taille W"
                value={jean ? String(jean.w) : ""}
                onChange={(e) => {
                  if (e.target.value === OTHER) return setSizeOther(true);
                  setSize(e.target.value ? jeanSizeValue(Number(e.target.value), jean?.l ?? null) : "");
                }}
                className={INPUT}
              >
                <option value="">À choisir</option>
                {JEANS_W_FR.map((r) => (
                  <option key={r.w} value={r.w}>
                    W{r.w} | FR {r.fr}
                  </option>
                ))}
                <option value={OTHER}>Autre (saisie libre)…</option>
              </select>
              <input
                aria-label="Longueur L (facultatif)"
                inputMode="numeric"
                placeholder="L"
                value={jean?.l ?? ""}
                disabled={!jean}
                onChange={(e) => {
                  const l = Number(e.target.value.replace(/\D/g, "").slice(0, 2));
                  if (jean) setSize(jeanSizeValue(jean.w, l >= 20 ? l : null));
                }}
                className={"w-[72px] shrink-0 font-medium"}
              />
            </span>
          ) : sizes.length > 0 && !sizeOther ? (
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
                  {sizeDisplay(category?.sizes, s)}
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
        <div className="sm:col-span-2">
          <ColorPicker name="color" value={color} onChange={setColor} />
        </div>
        <Field label="Matière">
          <input name="material" list="matieres" defaultValue={initial.material ?? ""} placeholder="Coton" className={INPUT} />
        </Field>
        <Field label="État">
          <select name="condition" className={INPUT} defaultValue={initial.condition ?? "tres_bon"}>
            <option value="">À préciser</option>
            {Object.entries(CONDITION_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </Field>
      </div>

      <h2>Prix</h2>
      <div className="grid gap-x-6 gap-y-6 sm:grid-cols-2">
        <PriceFields
          minMarginCents={minMarginCents}
          initial={{ purchase: initial.purchasePrice, price: initial.price, target: initial.targetPrice, floor: initial.floorPrice }}
        />
      </div>

      {category?.measures.length ? (
        <>
          <h2>Mesures à plat</h2>
          <p className="m-0 -mt-3 text-sm text-subtle">En centimètres, facultatives : remplies, elles s’ajoutent à la description.</p>
          <div className="grid gap-x-6 gap-y-5 sm:grid-cols-3">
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
        </>
      ) : null}

      <h2>L’annonce</h2>
      <Field label="Défauts" hint="Un par ligne. Laissez vide si l’article n’a pas de défaut.">
        <textarea name="defects" rows={2} defaultValue={(initial.defects ?? []).join("\n")} className={`${INPUT} py-2.5`} />
      </Field>
      <Field label="Phrase de présentation" hint="Une phrase qui décrit l’article (coupe, motif, détail), reprise en haut de la description. Proposée par l’IA, modifiable.">
        <textarea
          name="presentation"
          rows={2}
          defaultValue={initial.presentation ?? ""}
          placeholder="Pull col zippé en maille côtelée, logo brodé sur la poitrine."
          className={`${INPUT} py-2.5`}
        />
      </Field>

      <div className="flex flex-col gap-1.5">
        <div className="flex flex-wrap items-center gap-2">
          <label htmlFor="description" className="text-sm font-bold">
            Description de l’annonce
          </label>
          <button type="button" className="rv-lien ml-auto" onClick={() => regenerate()}>
            Réécrire avec mon modèle
          </button>
        </div>
        <textarea
          id="description"
          name="description"
          rows={12}
          value={description}
          onChange={(e) => {
            setDescription(e.target.value);
            setDescriptionAuto(false);
          }}
          placeholder="Laissée vide, la description est écrite automatiquement avec votre modèle (Réglages)."
          className={`${INPUT} py-3 leading-relaxed`}
        />
        <span className="text-xs text-subtle">
          « Réécrire avec mon modèle » reprend la fiche ci-dessus : pensez-y après avoir changé la taille, les mesures ou l’état.
        </span>
      </div>

      <Field label="Notes personnelles" hint="Jamais reprises dans l’annonce.">
        <textarea name="notes" rows={2} defaultValue={initial.notes ?? ""} className={`${INPUT} py-2.5`} />
      </Field>

      <datalist id="matieres">
        {MATERIALS.map((m) => (
          <option key={m} value={m} />
        ))}
      </datalist>

      {state.error ? (
        <p role="alert" className="m-0 bg-danger-soft px-4 py-3 font-bold text-danger">
          {state.error}
        </p>
      ) : null}
      {/* Sur ordinateur, les boutons restent visibles en bas de l'écran : pas besoin de descendre tout en bas. */}
      <div className="rv-valider">
        <Button
          type="submit"
          variant="primary"
          disabled={pending}
          onClick={() => {
            if (afterRef.current) afterRef.current.value = "";
          }}
        >
          {pending ? "Enregistrement…" : initial.itemId ? "Enregistrer" : "Créer l’article"}
        </Button>
        {nextCode ? (
          <Button
            type="submit"
            disabled={pending}
            onClick={() => {
              if (afterRef.current) afterRef.current.value = nextCode;
            }}
          >
            Enregistrer et passer au suivant
          </Button>
        ) : null}
        {initial.code ? <Link href={returnTo ?? `/articles/${initial.code}`} className="rv-lien">Annuler</Link> : null}
        <span className="ml-auto hidden text-xs text-subtle md:inline">Ctrl S pour enregistrer</span>
      </div>
    </form>
  );
}
