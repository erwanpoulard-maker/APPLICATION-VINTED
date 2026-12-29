"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { cn } from "@/components/ui/cn";
import { sameValue, STATE_LABEL, type Choice, type StockState } from "@/lib/stock/evaluate";
import { runStockCheck, useStockExtension } from "@/lib/stock/extension";
import { plural } from "@/lib/text/plural";
import { saveTemuLink, setStockChoice, setStockWatch } from "./actions";

export interface StockProductView {
  id: string;
  title: string;
  image: string | null;
  url: string | null;
  /** Lien Temu relisible par l'extension (page produit ou lien de partage). */
  linked: boolean;
  status: string;
  state: StockState;
  choice: Choice;
  options: { name: string; values: { value: string; available: boolean; left: number | null }[] }[];
  checked: string | null;
  since: string | null;
  problem: string | null;
  price: string | null;
  left: number | null;
}

export const STATE_CLS: Record<StockState, string> = {
  inconnu: "bg-sunken text-subtle",
  en_stock: "bg-ciel text-ink",
  stock_faible: "bg-jaune text-ink",
  taille_epuisee: "bg-danger-soft text-danger",
  epuise: "bg-danger-soft text-danger",
  retire: "bg-danger-soft text-danger",
};

function useRun() {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const run = (fn: () => Promise<{ error?: string }>) =>
    start(async () => {
      setError(null);
      const r = await fn();
      if (r.error) setError(r.error);
    });
  return { pending, error, setError, run };
}

/** « Suivre le stock » pour un produit gardé qui ne l'est pas encore. */
export function WatchButton({ id }: { id: string }) {
  const { pending, error, run } = useRun();
  return (
    <>
      <button type="button" disabled={pending} className="rv-outil" onClick={() => run(() => setStockWatch(id, true))}>
        Suivre le stock
      </button>
      {error ? <span className="w-full text-xs text-danger">{error}</span> : null}
    </>
  );
}

export function StockProduct({ p }: { p: StockProductView }) {
  const router = useRouter();
  const { pending, error, setError, run } = useRun();
  const hasExtension = useStockExtension();
  const [checking, setChecking] = useState(false);
  const [link, setLink] = useState("");
  const [size, setSize] = useState(p.choice["*"] ?? "");
  const wantedLabel = Object.values(p.choice).filter(Boolean).join(" · ");

  const isPicked = (name: string, value: string) => (p.choice[name] ? sameValue(p.choice[name], value) : p.choice["*"] ? sameValue(p.choice["*"], value) : false);
  const pick = (name: string, value: string) => {
    const next: Choice = { ...p.choice };
    const was = isPicked(name, value);
    delete next["*"];
    if (was) delete next[name];
    else next[name] = value;
    run(() => setStockChoice(p.id, next));
  };

  const checkNow = async () => {
    setChecking(true);
    setError(null);
    const r = await runStockCheck([p.id]);
    setChecking(false);
    if (!r) setError("L’extension n’a pas répondu : rechargez-la dans chrome://extensions, puis réessayez.");
    else if (!r.checked && !r.tabs) setError("Vérification impossible pour l’instant (voir « Vérification » plus bas).");
    router.refresh();
  };

  return (
    <div id={`p-${p.id}`} className={cn("flex flex-col gap-3 py-5", pending && "opacity-70")}>
      <div className="flex gap-4">
        {p.image ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={p.image} alt="" referrerPolicy="no-referrer" className="size-20 shrink-0 bg-sunken object-cover" />
        ) : null}
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className={cn(" px-2.5 py-1 text-xs font-bold", STATE_CLS[p.state])}>
              {p.linked ? STATE_LABEL[p.state] : "Lien Temu manquant"}
              {p.state === "stock_faible" && p.left != null ? ` · ${plural(p.left, "restant(s)")}` : ""}
            </span>
            {wantedLabel ? <span className="bg-sunken px-2.5 py-1 text-xs">Votre choix : {wantedLabel}</span> : null}
            {p.status === "achete" ? <span className="bg-pin px-2.5 py-1 text-xs text-white">Acheté</span> : null}
            {p.price ? <span className="text-xs tabular-nums text-subtle">Prix Temu {p.price}</span> : null}
          </div>
          <h3 className="m-0 text-[20px] leading-tight font-bold">{p.title}</h3>
          {p.linked ? (
            <p className="m-0 text-xs text-subtle">
              {p.checked ? `Vérifié ${p.checked}` : "Pas encore vérifié : ce sera fait depuis Chrome sur votre PC."}
              {p.since ? ` · dans cet état depuis ${p.since.replace(/^il y a /, "")}` : ""}
            </p>
          ) : null}
          {p.problem ? <p className="m-0 text-xs text-warn-ink">Dernier essai : {p.problem}</p> : null}
        </div>
      </div>

      {p.linked && p.options.length ? (
        <div className="flex flex-col gap-1.5">
          {p.options.map((o) => (
            <div key={o.name} className="flex flex-wrap items-center gap-1">
              <span className="mr-2 text-sm font-bold">{o.name}</span>
              {o.values.map((v) => (
                <button
                  key={v.value}
                  type="button"
                  disabled={pending}
                  aria-pressed={isPicked(o.name, v.value)}
                  title={v.available ? (v.left != null ? `${v.left} en stock` : "en stock") : "épuisé"}
                  onClick={() => pick(o.name, v.value)}
                  className={cn("rv-puce", !v.available && "line-through")}
                  data-on={isPicked(o.name, v.value) || undefined}
                >
                  {v.value}
                  {v.available && v.left != null && v.left <= 5 ? ` (${v.left})` : ""}
                </button>
              ))}
            </div>
          ))}
          <p className="m-0 text-xs text-subtle">
            {wantedLabel ? "Touchez une autre valeur pour changer, ou la vôtre pour l’enlever." : "Touchez votre taille (et votre couleur) : l’alerte portera sur elles. Sans choix, Vendia prévient quand le produit entier est épuisé."} Barré = épuisé.
          </p>
        </div>
      ) : null}

      {p.linked && !p.options.length && !p.checked ? (
        <form
          className="flex flex-wrap items-center gap-2 text-xs"
          onSubmit={(e) => {
            e.preventDefault();
            run(() => setStockChoice(p.id, size.trim() ? { "*": size.trim() } : {}));
          }}
        >
          <label htmlFor={`size-${p.id}`} className="text-subtle">
            Taille voulue (facultatif)
          </label>
          <input id={`size-${p.id}`} value={size} onChange={(e) => setSize(e.target.value)} placeholder="M, 38, Noir…" className="w-28" />
          <button type="submit" disabled={pending} className="rv-outil no-underline">
            OK
          </button>
          <span className="text-subtle">Les tailles de la page Temu s’afficheront après la première vérification.</span>
        </form>
      ) : null}

      {!p.linked ? (
        <form
          className="flex flex-wrap items-center gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            run(() => saveTemuLink(p.id, link));
          }}
        >
          <input
            value={link}
            onChange={(e) => setLink(e.target.value)}
            placeholder="Lien Temu du produit"
            className="min-w-0 flex-1"
            inputMode="url"
            autoComplete="off"
          />
          <button type="submit" disabled={pending || !link.trim()} className="bg-pin px-3 py-1.5 text-sm font-bold text-white disabled:opacity-60">
            Suivre ce lien
          </button>
        </form>
      ) : null}

      <div className="flex flex-wrap items-center gap-1.5 text-sm">
        {p.url && p.linked ? (
          <a className="rv-outil no-underline" href={p.url} target="_blank" rel="noreferrer">
            Voir sur Temu
          </a>
        ) : null}
        {p.linked && hasExtension ? (
          <button type="button" disabled={checking} className="rv-outil" onClick={checkNow}>
            {checking ? "Vérification…" : "Vérifier maintenant"}
          </button>
        ) : null}
        <button type="button" disabled={pending} className="px-3 py-1 text-subtle underline hover:text-ink" onClick={() => run(() => setStockWatch(p.id, false))}>
          Arrêter le suivi
        </button>
      </div>
      {error ? <p className="m-0 text-xs text-danger">{error}</p> : null}
    </div>
  );
}
