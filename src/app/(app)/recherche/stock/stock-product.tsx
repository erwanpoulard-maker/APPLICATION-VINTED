"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button, ButtonLink } from "@/components/ui/button";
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
  state: StockState;
  choice: Choice;
  options: { name: string; values: { value: string; available: boolean; left: number | null }[] }[];
  checked: string | null;
  /** « 3 jours » */
  since: string | null;
  problem: string | null;
  price: string | null;
  left: number | null;
  /** Une annonce est en ligne sur Vinted pour cet objet. */
  enVente: boolean;
}

function useRun() {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const run = (fn: () => Promise<{ error?: string }>) =>
    start(async () => {
      setError(null);
      const r = await fn().catch(() => ({ error: "Connexion perdue : ce n’est pas enregistré." }));
      if (r.error) setError(r.error);
    });
  return { pending, error, setError, run };
}

const Alerte = ({ children }: { children: string | null }) =>
  children ? (
    <p role="alert" className="ds-note text-danger">
      {children}
    </p>
  ) : null;

/** « Suivre le stock » pour un objet pris qui ne l'est pas encore. */
export function WatchButton({ id }: { id: string }) {
  const { pending, error, run } = useRun();
  return (
    <>
      <button type="button" disabled={pending} className="rv-lien" onClick={() => run(() => setStockWatch(id, true))}>
        Le surveiller
      </button>
      <Alerte>{error}</Alerte>
    </>
  );
}

/** Les tailles et couleurs de la page Temu. L'alerte porte sur celles que vous touchez. */
function Choix({ p, pending, run }: { p: StockProductView; pending: boolean; run: (fn: () => Promise<{ error?: string }>) => void }) {
  const pris = (nom: string, valeur: string) => (p.choice[nom] ? sameValue(p.choice[nom], valeur) : p.choice["*"] ? sameValue(p.choice["*"], valeur) : false);
  const toucher = (nom: string, valeur: string) => {
    const suite: Choice = { ...p.choice };
    const deja = pris(nom, valeur);
    delete suite["*"];
    if (deja) delete suite[nom];
    else suite[nom] = valeur;
    run(() => setStockChoice(p.id, suite));
  };
  return (
    <div className="ds-choix">
      {p.options.filter((o) => o.values.length > 1).map((o) => (
        <div key={o.name} className="rv-puces" role="group" aria-label={o.name}>
          <span>{o.name}</span>
          {o.values.map((v) => (
            <button
              key={v.value}
              type="button"
              className="rv-puce"
              disabled={pending}
              aria-pressed={pris(o.name, v.value)}
              data-on={pris(o.name, v.value) || undefined}
              data-epuise={!v.available || undefined}
              title={v.available ? (v.left != null ? `${v.left} en stock` : "en stock") : "épuisé"}
              onClick={() => toucher(o.name, v.value)}
            >
              {v.value}
              {v.available && v.left != null && v.left <= 5 ? <small>{v.left}</small> : null}
            </button>
          ))}
        </div>
      ))}
    </div>
  );
}

export function StockProduct({ p }: { p: StockProductView }) {
  const router = useRouter();
  const { pending, error, setError, run } = useRun();
  const extension = useStockExtension();
  const [lecture, setLecture] = useState(false);
  const choisi = Object.values(p.choice).filter(Boolean).join(", ");
  const aChoisir = p.options.some((o) => o.values.length > 1);
  const epuise = p.state === "taille_epuisee" || p.state === "epuise" || p.state === "retire";

  const verifier = async () => {
    setLecture(true);
    setError(null);
    const r = await runStockCheck([p.id]);
    setLecture(false);
    if (!r) setError("L’extension n’a pas répondu. Réessayez dans un instant.");
    else if (!r.checked && !r.tabs) setError("Impossible à lire pour l’instant.");
    router.refresh();
  };

  return (
    <li id={`p-${p.id}`} className="ds-rang" aria-busy={pending || undefined}>
      <Link href={`/recherche/objet/${p.id}`} className="ds-photo" aria-hidden="true" tabIndex={-1}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {p.image ? <img src={p.image} alt="" loading="lazy" referrerPolicy="no-referrer" /> : null}
      </Link>
      <div className="ds-quoi">
        <h3>
          <Link href={`/recherche/objet/${p.id}`}>{p.title}</Link>
        </h3>
        {p.linked ? (
          <>
            <p className="ds-temu" data-etat={p.state}>
              {STATE_LABEL[p.state]}
              {p.state === "stock_faible" && p.left != null ? `, ${plural(p.left, "restant(s)")}` : ""}
              {p.price ? `, ${p.price} sur Temu` : ""}
            </p>
            <p className="ds-note">
              {p.checked ? `Vérifié ${p.checked}` : "Sera vérifié par Chrome, sur votre PC"}
              {p.since ? `, ainsi depuis ${p.since}` : ""}
            </p>
          </>
        ) : null}
        {p.problem ? <p className="ds-note">{p.problem}</p> : null}
      </div>
      <div className="ds-suite">
        {p.enVente && epuise ? (
          <ButtonLink href={`/recherche/objet/${p.id}`} variant="primary" className="w-fit">
            Retirer de Vinted
          </ButtonLink>
        ) : null}
        {p.linked && aChoisir ? (
          <details open={(p.enVente && !choisi && !epuise) || undefined}>
            <summary className="rv-lien">{choisi ? `Surveillé : ${choisi}` : p.enVente ? "Laquelle vendez-vous ?" : "Choisir votre taille"}</summary>
            {choisi ? null : <p className="ds-note mt-3">Sans choix, Vendia prévient seulement quand tout est épuisé.</p>}
            <Choix p={p} pending={pending} run={run} />
          </details>
        ) : null}
        {p.linked && !p.options.length && !p.checked ? (
          <form className="ds-commande" action={(f) => run(() => setStockChoice(p.id, String(f.get("taille") ?? "").trim() ? { "*": String(f.get("taille")).trim() } : {}))}>
            <label>
              Votre taille, si vous la connaissez
              <input name="taille" defaultValue={p.choice["*"] ?? ""} placeholder="M, 38, Noir…" autoComplete="off" />
            </label>
            <Button type="submit" disabled={pending}>
              Noter
            </Button>
          </form>
        ) : null}
        {p.linked ? null : (
          <form className="ds-commande" action={(f) => run(() => saveTemuLink(p.id, String(f.get("lien") ?? "")))}>
            <label>
              Lien Temu de l’objet
              <input name="lien" inputMode="url" autoComplete="off" required placeholder="https://www.temu.com/…" />
            </label>
            <Button type="submit" disabled={pending}>
              Surveiller ce lien
            </Button>
          </form>
        )}
        <div className="ds-boutons">
          {p.linked && extension ? (
            <button type="button" className="rv-lien" disabled={lecture} onClick={() => void verifier()}>
              {lecture ? "Lecture…" : "Vérifier"}
            </button>
          ) : null}
          {p.url && p.linked ? (
            <a className="rv-lien" href={p.url} target="_blank" rel="noreferrer">
              Voir sur Temu
            </a>
          ) : null}
          <button type="button" className="rv-lien" disabled={pending} onClick={() => run(() => setStockWatch(p.id, false))}>
            Ne plus surveiller
          </button>
        </div>
        <Alerte>{error}</Alerte>
      </div>
    </li>
  );
}
