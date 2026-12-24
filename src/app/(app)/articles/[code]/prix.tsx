"use client";

import { createContext, use, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Metre, longueurRuban } from "@/components/revers/metre";
import { dire } from "@/components/ui/toast";
import { adviseOffer, formatEuroShort, resolveLevels, type OfferAction, type PriceLevels } from "@/lib/domain/pricing";
import { counterLadder } from "@/lib/domain/negotiation";
import { formatCentsShort, parseEurosToCents } from "@/lib/money";
import { saisir } from "../saisie-actions";
import { CopyBlock } from "./copy-block";

const Contexte = createContext<{ prix: number | null; setPrix: (c: number | null) => void }>({ prix: null, setPrix: () => {} });
export const usePrix = () => use(Contexte);

/** Le prix en cours de réglage : le grand chiffre de la scène suit le ruban. */
export function PrixDeLaFiche({ initial, children }: { initial: number | null; children: React.ReactNode }) {
  const [prix, setPrix] = useState(initial);
  const [base, setBase] = useState(initial);
  if (initial !== base) {
    setBase(initial);
    setPrix(initial);
  }
  return <Contexte value={{ prix, setPrix }}>{children}</Contexte>;
}

const VERDICT: Record<OfferAction, string> = { accepter: "Acceptez", contre_offre: "Répondez", refuser: "Refusez" };

/** Ruban, prix visé, plancher, et « on m'a offert X € : que faire ? ». Rien n'est envoyé à Vinted. */
export function Prix({ itemId, levels, enVente }: { itemId: string; levels: PriceLevels; enVente: boolean }) {
  const router = useRouter();
  const { prix, setPrix } = usePrix();
  const [ecrit, setEcrit] = useState<string | null>(null);
  const [offre, setOffre] = useState("");
  const [pending, start] = useTransition();
  const garde = levels.listed;
  const valeur = prix ?? garde;
  const [max, setMax] = useState(longueurRuban(garde));
  const change = valeur !== garde;
  const r = resolveLevels({ ...levels, listed: valeur, target: levels.target != null ? Math.min(levels.target, valeur) : null, floor: levels.floor != null ? Math.min(levels.floor, valeur) : null });
  const { steps } = counterLadder({ ...levels, listed: valeur });
  const montant = offre.trim() ? parseEurosToCents(offre) : null;
  const conseil = montant != null && montant > 0 ? adviseOffer(montant, { ...levels, listed: valeur }) : null;

  const enregistrer = (cents: number, annulable = true) =>
    start(async () => {
      const s = await saisir(itemId, "prix", formatCentsShort(cents));
      if (s.error) return dire(s.error);
      dire(`Prix enregistré : ${formatEuroShort(cents)}${enVente ? ". Changez-le aussi sur Vinted." : ""}`, annulable ? () => { setPrix(garde); enregistrer(garde, false); } : undefined);
      router.refresh();
    });
  const lire = () => {
    if (ecrit == null) return;
    const c = parseEurosToCents(ecrit.replace("€", ""));
    if (c != null && c > 0) {
      setPrix(c);
      if (c / 100 > max) setMax(longueurRuban(c));
    }
    setEcrit(null);
  };

  return (
    <div className="flex flex-col">
      <Metre valeur={valeur} max={max} zone={[r.floor, r.target]} onChange={setPrix}>
        <output className="rv-num">
          <input
            className="rv-nu"
            inputMode="decimal"
            aria-label="Prix affiché, à taper"
            value={ecrit ?? formatEuroShort(valeur)}
            style={{ width: `${(ecrit ?? formatEuroShort(valeur)).length * 0.74 + 0.4}em` }}
            onFocus={(e) => {
              setEcrit(formatCentsShort(valeur));
              const el = e.currentTarget;
              requestAnimationFrame(() => el.select());
            }}
            onChange={(e) => setEcrit(e.target.value)}
            onBlur={lire}
            onKeyDown={(e) => {
              if (e.key === "Enter") e.currentTarget.blur();
            }}
          />
        </output>
      </Metre>
      {change ? (
        <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2">
          <button type="button" className="rv-btn rv-k rv-revers" disabled={pending} onClick={() => enregistrer(valeur)}>
            {pending ? "Un instant" : `Garder ${formatEuroShort(valeur)}`}
          </button>
          <button type="button" className="rv-lien" onClick={() => setPrix(garde)}>
            Revenir à {formatEuroShort(garde)}
          </button>
        </div>
      ) : null}
      <p className="rv-paliers rv-num m-0">
        <span>
          Vous visez <b>{formatEuroShort(r.target)}</b>
        </span>
        <span>
          Jamais sous <b>{formatEuroShort(r.floor)}</b>
          {r.floorSource === "marge" ? " (votre marge)" : ""}
        </span>
        <span>
          Offre minimale sur Vinted <b>{formatEuroShort(r.lowestOffer)}</b>
        </span>
      </p>
      <div className="rv-offre">
        <label htmlFor="offre">Offre reçue</label>
        <input id="offre" className="rv-nu" inputMode="decimal" placeholder="€" autoComplete="off" value={offre} onChange={(e) => setOffre(e.target.value)} />
        <span className="rv-verdict" aria-live="polite">
          {offre.trim() && !conseil ? "Montant illisible." : null}
          {conseil ? `${VERDICT[conseil.action]}${conseil.counter != null ? ` ${formatEuroShort(conseil.counter)}` : ""}.` : null}
          {!offre.trim() && steps.length > 1 ? <span className="font-normal text-subtle">Vos contre-offres : {steps.map((s) => formatEuroShort(s)).join(", puis ")}.</span> : null}
        </span>
      </div>
      {conseil ? (
        <div className="mt-4 flex flex-col gap-3">
          <p className="m-0 text-sm">
            {conseil.reason}
            {conseil.action === "accepter" ? ` Vous touchez ${formatEuroShort(conseil.net)}${conseil.profit != null ? `, soit ${formatEuroShort(Math.abs(conseil.profit))} de ${conseil.profit >= 0 ? "bénéfice" : "perte"}` : ""}.` : ""}
            {conseil.belowVintedLimit ? " Cette offre est plus basse que ce que Vinted permet : elle a sans doute été écrite en message." : ""}
          </p>
          <CopyBlock label="Réponse à copier" text={conseil.message} multiline />
          {conseil.action === "accepter" ? (
            <p className="m-0 text-xs text-subtle">Après avoir accepté, vérifiez le prix de l’annonce : chez certains vendeurs, Vinted teste une baisse automatique.</p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
