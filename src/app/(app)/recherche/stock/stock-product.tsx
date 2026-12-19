"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { cn } from "@/components/ui/cn";
import { sameValue, STATE_LABEL, type Choice, type StockState } from "@/lib/stock/evaluate";
import { runStockCheck, useStockExtension } from "@/lib/stock/extension";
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
  en_stock: "bg-[#e3f4e8] text-[#1d6b37]",
  stock_faible: "bg-[#fff3d6] text-[#7a5300]",
  taille_epuisee: "bg-[#fdeceb] text-[#a1281b]",
  epuise: "bg-[#fdeceb] text-[#a1281b]",
  retire: "bg-[#fdeceb] text-[#a1281b]",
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
      <button type="button" disabled={pending} className="rounded-full border border-line-strong px-3 py-1 text-xs hover:bg-sunken disabled:opacity-60" onClick={() => run(() => setStockWatch(id, true))}>
        Suivre le stock
      </button>
      {error ? <span className="w-full text-xs text-[#a1281b]">{error}</span> : null}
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
    else if (!r.checked && !r.tabs) setError("Vérification impossible pour l’instant (voir « Vérification » plus bas).");
    router.refresh();
  };

  return (
    <div id={`p-${p.id}`} className={cn("flex flex-col gap-2 py-3", pending && "opacity-70")}>
      <div className="flex gap-3">
        {p.image ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={p.image} alt="" referrerPolicy="no-referrer" className="size-14 shrink-0 rounded-md bg-sunken object-cover" />
        ) : null}
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className={cn("rounded-full px-2 py-0.5 text-xs font-semibold", STATE_CLS[p.state])}>
              {p.linked ? STATE_LABEL[p.state] : "Lien Temu manquant"}
              {p.state === "stock_faible" && p.left != null ? ` · ${p.left} restant(s)` : ""}
            </span>
            {wantedLabel ? <span className="rounded-full bg-sunken px-2 py-0.5 text-xs">Votre choix : {wantedLabel}</span> : null}
            {p.status === "achete" ? <span className="rounded-full bg-pin px-2 py-0.5 text-xs text-white">Acheté</span> : null}
            {p.price ? <span className="text-xs tabular-nums text-subtle">Prix Temu {p.price}</span> : null}
          </div>
          <h3 className="m-0 text-[15px] leading-snug font-semibold">{p.title}</h3>
          {p.linked ? (
            <p className="m-0 text-xs text-subtle">
              {p.checked ? `Vérifié ${p.checked}` : "Pas encore vérifié : ce sera fait depuis Chrome sur votre PC."}
              {p.since ? ` · dans cet état depuis ${p.since.replace(/^il y a /, "")}` : ""}
            </p>
          ) : null}
          {p.problem ? <p className="m-0 text-xs text-[#7a5300]">Dernier essai : {p.problem}</p> : null}
        </div>
      </div>

      {p.linked && p.options.length ? (
        <div className="flex flex-col gap-1.5">
          {p.options.map((o) => (
            <div key={o.name} className="flex flex-wrap items-center gap-1.5 text-xs">
              <span className="text-subtle">{o.name} :</span>
              {o.values.map((v) => (
                <button
                  key={v.value}
                  type="button"
                  disabled={pending}
                  aria-pressed={isPicked(o.name, v.value)}
                  title={v.available ? (v.left != null ? `${v.left} en stock` : "en stock") : "épuisé"}
                  onClick={() => pick(o.name, v.value)}
                  className={cn(
                    "rounded-full border px-2.5 py-1",
                    isPicked(o.name, v.value)
                      ? v.available
                        ? "border-pin bg-pin text-white"
                        : "border-[#a1281b] bg-[#a1281b] text-white line-through"
                      : "border-line-strong bg-surface hover:bg-sunken",
                    !v.available && !isPicked(o.name, v.value) && "text-subtle line-through",
                  )}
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
          <input id={`size-${p.id}`} value={size} onChange={(e) => setSize(e.target.value)} placeholder="M, 38, Noir…" className="h-8 w-28 rounded-md border border-line-strong px-2 text-sm" />
          <button type="submit" disabled={pending} className="rounded-full border border-line-strong px-3 py-1 hover:bg-sunken">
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
            className="h-9 min-w-0 flex-1 rounded-md border border-line-strong px-2 text-sm"
            inputMode="url"
            autoComplete="off"
          />
          <button type="submit" disabled={pending || !link.trim()} className="rounded-full bg-pin px-3 py-1.5 text-sm font-semibold text-white disabled:opacity-60">
            Suivre ce lien
          </button>
        </form>
      ) : null}

      <div className="flex flex-wrap items-center gap-1.5 text-sm">
        {p.url && p.linked ? (
          <a className="rounded-full border border-line-strong px-3 py-1 no-underline hover:bg-sunken" href={p.url} target="_blank" rel="noreferrer">
            Voir sur Temu
          </a>
        ) : null}
        {p.linked && hasExtension ? (
          <button type="button" disabled={checking} className="rounded-full border border-line-strong px-3 py-1 hover:bg-sunken disabled:opacity-60" onClick={checkNow}>
            {checking ? "Vérification…" : "Vérifier maintenant"}
          </button>
        ) : null}
        <button type="button" disabled={pending} className="rounded-full px-3 py-1 text-subtle underline hover:text-ink" onClick={() => run(() => setStockWatch(p.id, false))}>
          Arrêter le suivi
        </button>
      </div>
      {error ? <p className="m-0 text-xs text-[#a1281b]">{error}</p> : null}
    </div>
  );
}
