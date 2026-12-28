"use client";

import { createContext, use, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ChampPrix } from "@/components/revers/champ-prix";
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

/** Pas encore de prix : on glisse le ruban ou on tape, et c'est tout. L'article reste où il est. */
export function PremierPrix({ itemId }: { itemId: string }) {
  const router = useRouter();
  const { prix, setPrix } = usePrix();
  const [max, setMax] = useState(40);
  const [pending, start] = useTransition();
  const enregistrer = () => {
    if (prix == null) return;
    start(async () => {
      const s = await saisir(itemId, "prix", formatCentsShort(prix)).catch(() => ({ error: "Connexion perdue : ce n’est pas enregistré." }) as Awaited<ReturnType<typeof saisir>>);
      if (s.error) return dire(s.error);
      dire(s.etape === "pret" ? "Prix enregistré. Cet article est prêt, publiez-le quand vous voulez." : `Prix enregistré : ${formatEuroShort(prix)}`);
      router.refresh();
    });
  };
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        enregistrer();
      }}
    >
      <Metre
        valeur={prix ?? (max / 2) * 100}
        max={max}
        onChange={setPrix}
      >
        <output className="rv-num">
          <ChampPrix
            className="rv-premier-prix"
            aria-label="Prix de l’article, à taper"
            placeholder="Prix ?"
            cents={prix}
            onCents={(c) => {
              setPrix(c);
              if (c != null && c / 100 > max) setMax(longueurRuban(c));
            }}
          />
        </output>
      </Metre>
      <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2">
        <button className="rv-btn rv-k rv-revers" disabled={prix == null || pending}>
          {pending ? "Un instant" : prix == null ? "Garder ce prix" : `Garder ${formatEuroShort(prix)}`}
        </button>
        <span className="text-sm text-subtle">Rien n’est mis en vente.</span>
      </div>
    </form>
  );
}

/** Ruban, prix visé, plancher, et « on m'a offert X € : que faire ? ». Rien n'est envoyé à Vinted. */
export function Prix({ itemId, levels, enVente }: { itemId: string; levels: PriceLevels; enVente: boolean }) {
  const router = useRouter();
  const { prix, setPrix } = usePrix();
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

  return (
    <div className="flex flex-col">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (change) enregistrer(valeur);
        }}
      >
        <Metre valeur={valeur} max={max} zone={[r.floor, r.target]} onChange={setPrix}>
          <output className="rv-num">
            <ChampPrix
              ajuste
              aria-label="Prix affiché, à taper"
              cents={valeur}
              onCents={(c) => {
                // Case vidée le temps de retaper : l'ancien prix reste.
                setPrix(c ?? garde);
                if (c != null && c / 100 > max) setMax(longueurRuban(c));
              }}
            />
          </output>
        </Metre>
        {change ? (
          <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2">
            <button className="rv-btn rv-k rv-revers" disabled={pending}>
              {pending ? "Un instant" : `Garder ${formatEuroShort(valeur)}`}
            </button>
            <button type="button" className="rv-lien" onClick={() => setPrix(garde)}>
              Revenir à {formatEuroShort(garde)}
            </button>
          </div>
        ) : null}
      </form>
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
