"use client";

import { useState } from "react";
import { cn } from "@/components/ui/cn";
import { parseEurosToCents } from "@/lib/money";
import { adviseOffer, formatEuroShort, resolveLevels, type OfferAction, type PriceLevels } from "@/lib/domain/pricing";
import { CopyBlock } from "./copy-block";
import { counterLadder } from "@/lib/domain/negotiation";

const ACTION: Record<OfferAction, { label: string; tone: string }> = {
  accepter: { label: "Accepter", tone: "tone-green" },
  contre_offre: { label: "Contre-offrir", tone: "tone-blue" },
  refuser: { label: "Refuser", tone: "tone-orange" },
};

/** Trois niveaux de prix + « on m'a offert X € : que faire ? ». Rien n'est envoyé : vous répondez vous-même sur Vinted. */
export function OfferCalculator({ levels }: { levels: PriceLevels }) {
  const [raw, setRaw] = useState("");
  const offer = raw.trim() ? parseEurosToCents(raw) : null;
  const r = resolveLevels(levels);
  const advice = offer != null && offer > 0 ? adviseOffer(offer, levels) : null;

  return (
    <div className="flex flex-col gap-3">
      <dl className="m-0 grid grid-cols-3 gap-2 text-center">
        <Level label="Affiché" value={r.listed} strong />
        <Level label="Visé" value={r.target} note={r.targetSource === "defaut" ? "proposé" : undefined} />
        <Level label="Plancher" value={r.floor} note={r.floorSource === "defaut" ? "proposé" : r.floorSource === "marge" ? "votre marge" : undefined} />
      </dl>
      <p className="m-0 text-xs text-subtle">
        Offre la plus basse possible sur Vinted : {formatEuroShort(r.lowestOffer)}.
        {r.targetSource === "defaut" || r.floorSource === "defaut" ? " Les montants « proposés » se règlent dans « Modifier la fiche »." : null}
      </p>

      <Ladder levels={levels} />

      <label className="flex flex-col gap-1.5 text-[13px] font-[550]">
        Une offre reçue ?
        <input
          inputMode="decimal"
          value={raw}
          onChange={(e) => setRaw(e.target.value)}
          placeholder="Montant proposé, ex. 15"
          className="h-[38px] w-full rounded-md border border-line-strong bg-surface px-3 text-sm text-ink outline-none transition-[border-color,box-shadow] focus:border-pin focus:shadow-[0_0_0_3px_rgb(14_107_79/0.15)]"
        />
      </label>

      {raw.trim() && !advice ? <p className="m-0 text-xs text-subtle">Montant illisible.</p> : null}

      {advice ? (
        <div className="flex flex-col gap-2.5 rounded-md border border-line bg-sunken p-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className={cn("rounded-sm border px-2 py-0.5 text-sm font-[650]", ACTION[advice.action].tone)}>
              {ACTION[advice.action].label}
              {advice.counter != null ? ` à ${formatEuroShort(advice.counter)}` : null}
            </span>
            {advice.action === "accepter" ? (
              <span className="text-xs text-subtle">
                vous touchez {formatEuroShort(advice.net)}
                {advice.profit != null ? `, soit ${formatEuroShort(Math.abs(advice.profit))} de ${advice.profit >= 0 ? "bénéfice" : "perte"}` : null}
              </span>
            ) : null}
          </div>
          <p className="m-0 text-sm text-muted">{advice.reason}</p>
          {advice.belowVintedLimit ? (
            <p className="m-0 text-xs text-subtle">Cette offre est plus basse que ce que Vinted permet : elle a sans doute été écrite en message.</p>
          ) : null}
          <CopyBlock label="Réponse à copier" text={advice.message} multiline />
          {advice.action === "accepter" ? (
            <p className="m-0 text-xs text-subtle">
              Après avoir accepté, jetez un œil au prix de l’annonce : d’après l’aide Vinted, les autres acheteurs gardent le prix d’origine, mais Vinted teste chez certains vendeurs une baisse automatique.
            </p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

function Level({ label, value, note, strong = false }: { label: string; value: number; note?: string; strong?: boolean }) {
  return (
    <div className={cn("rounded-md border px-2 py-2", strong ? "tone-green" : "border-line bg-surface")}>
      <dt className="text-xs text-subtle">{label}</dt>
      <dd className="m-0 text-lg font-[650] tabular-nums tracking-[-0.02em]">{formatEuroShort(value)}</dd>
      {note ? <span className="text-[11px] text-subtle">{note}</span> : null}
    </div>
  );
}

/** Paliers de contre-offre : si l'acheteur refuse, on passe au suivant, jamais sous le plancher. */
function Ladder({ levels }: { levels: PriceLevels }) {
  const { steps } = counterLadder(levels);
  if (steps.length < 2) return null;
  return (
    <p className="m-0 rounded-md border border-line bg-surface px-3 py-2 text-xs text-muted">
      <span className="font-[550] text-ink">Vos paliers de contre-offre : </span>
      {steps.map((s, i) => (
        <span key={s}>
          {i > 0 ? " → " : ""}
          {i === steps.length - 1 ? "dernier prix " : `${i + 1}${i === 0 ? "re" : "e"} `}
          <span className="font-[650] text-ink tabular-nums">{formatEuroShort(s)}</span>
        </span>
      ))}
      . Si l’acheteur refuse, passez au palier suivant.
    </p>
  );
}
