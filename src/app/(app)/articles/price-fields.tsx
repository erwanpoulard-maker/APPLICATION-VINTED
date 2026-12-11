"use client";

import { useEffect, useRef, useState } from "react";
import { cn } from "@/components/ui/cn";
import { parseEurosToCents, formatCentsInput } from "@/lib/money";
import { checkLevels, formatEuroShort, lowestPossibleOffer, marginFloor, suggestLevels } from "@/lib/domain/pricing";

const INPUT =
  "h-[38px] w-full rounded-md border border-line-strong bg-surface px-3 text-sm text-ink outline-none transition-[border-color,box-shadow] focus:border-pin focus:shadow-[0_0_0_3px_rgb(14_107_79/0.15)]";

export interface PriceFieldValues {
  purchase?: string | null;
  price?: string | null;
  target?: string | null;
  floor?: string | null;
}

/**
 * Prix d'achat + les trois niveaux : prix affiché, prix visé, prix plancher.
 * Les remarques se mettent à jour pendant la saisie.
 */
export function PriceFields({ initial, minMarginCents }: { initial: PriceFieldValues; minMarginCents: number }) {
  const [purchase, setPurchase] = useState(initial.purchase ?? "");
  const [price, setPrice] = useState(initial.price ?? "");
  const [target, setTarget] = useState(initial.target ?? "");
  const [floor, setFloor] = useState(initial.floor ?? "");

  // « Changer le prix » (depuis le téléphone) ouvre la fiche avec #prix : on descend directement ici.
  const ref = useRef<HTMLFieldSetElement>(null);
  useEffect(() => {
    if (window.location.hash === "#prix") ref.current?.scrollIntoView({ block: "start" });
  }, []);

  const cents = (s: string) => (s.trim() ? parseEurosToCents(s) : null);
  const listed = cents(price);
  const purchaseCents = cents(purchase);
  const byMargin = marginFloor(purchaseCents, minMarginCents);
  const notes = listed ? checkLevels({ listed, target: cents(target), floor: cents(floor), purchase: purchaseCents, minMargin: minMarginCents }) : [];
  const suggestion = listed ? suggestLevels(listed, purchaseCents, minMarginCents) : null;

  return (
    <fieldset ref={ref} id="prix" className="m-0 flex scroll-mt-4 flex-col gap-3 border-0 p-0 sm:col-span-2">
      <legend className="mb-1.5 text-[13px] font-[550]">
        Prix <span className="font-normal text-subtle">· le visé et le plancher restent privés, ils servent à répondre aux offres</span>
      </legend>
      <div className="grid gap-3 sm:grid-cols-4">
        <Money label="Prix d’achat" name="purchase_price" value={purchase} onChange={setPurchase} placeholder="4,00 €" />
        <Money label="Prix affiché" name="price" value={price} onChange={setPrice} placeholder="22,00 €" hint="celui de l’annonce" />
        <Money label="Prix visé" name="target_price" value={target} onChange={setTarget} placeholder={suggestion ? formatCentsInput(suggestion.target)! : "19,00 €"} hint="ce que vous espérez" />
        <Money label="Prix plancher" name="floor_price" value={floor} onChange={setFloor} placeholder={suggestion ? formatCentsInput(suggestion.floor)! : "16,00 €"} hint="en dessous, vous ne vendez pas" />
      </div>

      {listed ? (
        <div className="flex flex-col gap-1.5 text-xs text-subtle">
          <p className="m-0">
            Sur Vinted, un acheteur ne peut pas offrir moins de <strong className="font-[550] text-ink">{formatEuroShort(lowestPossibleOffer(listed))}</strong> pour ce prix.
            {byMargin != null ? (
              <>
                {" "}Avec votre marge minimale, ne vendez pas sous <strong className="font-[550] text-ink">{formatEuroShort(byMargin)}</strong>.
              </>
            ) : null}
            {suggestion && (!target.trim() || !floor.trim()) ? (
              <>
                {" "}
                <button
                  type="button"
                  className="rounded-sm border border-line-strong bg-surface px-1.5 py-px font-[550] text-ink hover:bg-sunken"
                  onClick={() => {
                    if (!target.trim()) setTarget(formatCentsInput(suggestion.target)!);
                    if (!floor.trim()) setFloor(formatCentsInput(suggestion.floor)!);
                  }}
                >
                  Remplir : visé {formatEuroShort(suggestion.target)}, plancher {formatEuroShort(suggestion.floor)}
                </button>
              </>
            ) : null}
          </p>
          {notes.map((n) => (
            <p key={n.text} className={cn("m-0 rounded-sm border px-2 py-1", n.tone === "erreur" ? "tone-orange" : "tone-neutral")}>
              {n.text}
            </p>
          ))}
        </div>
      ) : null}
    </fieldset>
  );
}

function Money({
  label,
  name,
  value,
  onChange,
  placeholder,
  hint,
}: {
  label: string;
  name: string;
  value: string;
  onChange: (v: string) => void;
  placeholder: string;
  hint?: string;
}) {
  return (
    <label className="flex flex-col gap-1.5 text-[13px] font-[550]">
      {label}
      <input name={name} inputMode="decimal" value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} className={INPUT} />
      {hint ? <span className="text-xs font-normal text-subtle">{hint}</span> : null}
    </label>
  );
}
