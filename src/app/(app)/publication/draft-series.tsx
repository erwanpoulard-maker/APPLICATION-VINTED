"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { plural } from "@/lib/text/plural";
import { VINTED_SELL_URL } from "@/lib/extension/listing";
import { askExtension, readVintedDrafts, toJpegDataUrl, type VintedDraft, shopForExtension } from "@/lib/extension/bridge";
import { useExtension } from "@/components/extension/use-extension";
import { loadVintedListing } from "./serie-actions";

export interface SeriesItem {
  code: string;
  title: string;
  thumbUrl: string | null;
  /** Ce qui manque encore : l'article part quand même, Vinted gardera un brouillon incomplet. */
  missing?: string[];
}

/** Ce que l'extension garde de la série (voir pli-bridge.js). */
interface ExtSeries {
  id: string;
  codes: string[];
  total: number;
  index: number;
  stopped: boolean;
  pauseSec?: number;
}

const STORE = "pli-serie-brouillons";
const PAUSE_STORE = "pli-serie-pause";
/** Pause fixe entre deux brouillons : choisie ici, affichée en compte à rebours dans Vinted. */
const PAUSES: [number, string][] = [
  [0, "aucune pause"],
  [30, "30 secondes"],
  [60, "1 minute"],
  [90, "1 minute 30"],
  [120, "2 minutes"],
  [180, "3 minutes"],
  [300, "5 minutes"],
];
const savedPause = () => {
  const v = typeof window === "undefined" ? null : Number(window.localStorage.getItem(PAUSE_STORE));
  return v !== null && PAUSES.some(([s]) => s === v) ? v : 90;
};
const pauseLabel = (sec: number) => PAUSES.find(([s]) => s === sec)?.[1] ?? `${sec} s`;
const newSeriesId = () => Math.random().toString(36).slice(2, 10);
// Lu seulement côté navigateur ; au premier rendu « series » est encore vide, donc rien ne diffère du serveur.
const savedSeriesId = () => (typeof window === "undefined" ? null : window.localStorage.getItem(STORE));

/**
 * Série de brouillons : vous choisissez les articles, Vendia les passe à l'extension UN PAR UN.
 * Pour chaque article, Vinted se remplit et c'est VOUS qui cliquez « Sauvegarder le brouillon » ;
 * l'article suivant s'ouvre alors tout seul. Aucun clic automatique sur un bouton de Vinted.
 */
export function DraftSeries({ items, noPhoto = 0 }: { items: SeriesItem[]; noPhoto?: number }) {
  const ext = useExtension();
  const [open, setOpen] = useState(false);
  const [picked, setPicked] = useState<Set<string>>(() => new Set(items.map((i) => i.code)));
  const [series, setSeries] = useState<ExtSeries | null>(null);
  const [mine, setMine] = useState<string | null>(savedSeriesId);
  const [pauseSec, setPauseSec] = useState<number>(savedPause);
  const [preparing, setPreparing] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const sent = useRef<string | null>(null);
  const [summary, setSummary] = useState<Record<string, VintedDraft> | null>(null);

  const titleOf = useCallback((code: string) => items.find((i) => i.code === code)?.title ?? code, [items]);

  /** Prépare l'article n° index de la série et le passe à l'extension. */
  const sendItem = useCallback(async (s: ExtSeries) => {
    const key = `${s.id}:${s.index}`;
    if (sent.current === key) return;
    sent.current = key;
    const code = s.codes[s.index];
    setProblem(null);
    try {
      setPreparing(`Préparation de ${code}…`);
      const data = await loadVintedListing(code);
      if (!data) throw new Error(`${code} introuvable dans Vendia`);
      const photos: string[] = [];
      for (const [i, url] of data.photoUrls.entries()) {
        setPreparing(`Préparation de ${code} : photo ${i + 1}/${data.photoUrls.length}…`);
        photos.push(await toJpegDataUrl(url));
      }
      const answer = await askExtension<{ type: string; message?: string }>(
        // Brouillon enregistré tout seul, même incomplet, puis article suivant : la série ne s'arrête pas.
        { type: "listing", autoFill: true, draft: true, series: { id: s.id, index: s.index, total: s.total }, listing: { ...data.listing, photos }, shop: await shopForExtension() },
        ["stored", "error"],
        5000,
      );
      if (!answer || answer.type === "error") throw new Error(answer?.message ?? "l’extension n’a pas répondu");
    } catch (e) {
      sent.current = null;
      setProblem(e instanceof Error ? e.message : "erreur inconnue");
    } finally {
      setPreparing(null);
    }
  }, []);

  // L'extension prévient à chaque brouillon enregistré : on prépare le suivant.
  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.source !== window || event.data?.source !== "pli-extension" || event.data.type !== "series") return;
      const s = event.data.series as ExtSeries | null;
      setSeries(s);
    };
    window.addEventListener("message", onMessage);
    // Au chargement : une série en cours ou arrêtée sur ce PC ?
    askExtension<{ type: string; series: ExtSeries | null }>({ type: "series-get" }, ["series"], 1500).then((r) => r && setSeries(r.series));
    return () => window.removeEventListener("message", onMessage);
  }, []);

  const ours = series && mine && series.id === mine ? series : null;
  const running = !!ours && !ours.stopped && ours.index < ours.total;

  const finished = !!ours && ours.index >= ours.total;
  useEffect(() => {
    if (finished && ours) void readVintedDrafts(ours.codes).then(setSummary);
  }, [finished, ours]);

  useEffect(() => {
    if (ours && running && sent.current !== null && sent.current !== `${ours.id}:${ours.index}`) void sendItem(ours);
  }, [ours, running, sendItem]);

  /** Lance (ou relance) la série. L'onglet Vinted s'ouvre pendant le clic, sinon Chrome le bloque. */
  async function start(codes: string[], index: number, id?: string) {
    const tab = window.open(VINTED_SELL_URL, "_blank");
    const seriesId = id ?? newSeriesId();
    window.localStorage.setItem(STORE, seriesId);
    setMine(seriesId);
    const r = await askExtension<{ type: string; series: ExtSeries | null }>(
      { type: "series-start", series: { id: seriesId, codes, index, pauseSec } },
      ["series"],
      3000,
    );
    if (!r?.series) {
      tab?.close();
      setProblem("l’extension n’a pas répondu : rechargez cette page, puis réessayez");
      return;
    }
    setSeries(r.series);
    sent.current = null;
    await sendItem(r.series);
  }

  async function stop() {
    const r = await askExtension<{ type: string; series: ExtSeries | null }>({ type: "series-stop" }, ["series"], 2000);
    if (r) setSeries(r.series);
  }

  if (items.length === 0 && !ours) return null;
  if (ext.kind === "phone" || ext.kind === "browser" || ext.kind === "missing") {
    return (
      <p className="m-0 text-sm text-subtle">
        Brouillons en série : depuis l’ordinateur, avec l’extension Vendia.{" "}
        {ext.kind === "missing" ? <Link href="/extension">Installer l’extension</Link> : null}
      </p>
    );
  }

  // Série en cours ou arrêtée.
  if (ours) {
    const done = ours.index >= ours.total;
    return (
      <div className="flex flex-col gap-2 rounded-md border border-line bg-sunken px-3 py-2.5 text-sm">
        <div className="flex flex-wrap items-center gap-3">
          <b>
            {done
              ? `Série terminée : ${plural(ours.total, "article(s)")}.`
              : ours.stopped
                ? `Série arrêtée à ${ours.index + 1} sur ${ours.total}.`
                : `Série en cours : ${ours.index + 1} sur ${ours.total}`}
          </b>
          <progress max={ours.total} value={ours.index} className="h-2 w-40" />
          {running ? (
            <>
              <span className="text-subtle">{preparing ?? `${ours.codes[ours.index]} · ${titleOf(ours.codes[ours.index])}`}</span>
              <Button type="button" onClick={stop}>
                Arrêter la série
              </Button>
            </>
          ) : null}
          {ours.stopped && !done ? (
            <Button type="button" variant="primary" onClick={() => start(ours.codes, ours.index, ours.id)}>
              Reprendre ({ours.codes[ours.index]})
            </Button>
          ) : null}
          {done || ours.stopped ? (
            <Button
              type="button"
              onClick={() => {
                window.localStorage.removeItem(STORE);
                setMine(null);
                sent.current = null;
              }}
            >
              Nouvelle série
            </Button>
          ) : null}
        </div>
        {summary && ours ? (
          <ul className="m-0 flex list-none flex-col gap-0.5 p-0 text-xs">
            {ours.codes.map((c) => {
              const d = summary[c];
              return (
                <li key={c}>
                  <Link href={`/articles/${c}`} className="font-mono">
                    {c}
                  </Link>{" "}
                  {titleOf(c) !== c ? titleOf(c) : ""} :{" "}
                  {!d ? (
                    <span className="text-subtle">passé, pas de brouillon</span>
                  ) : d.missing.length ? (
                    <span className="text-[#6b3d06]">à compléter sur Vinted : {d.missing.join(", ")}</span>
                  ) : (
                    <span className="text-[#14432f]">brouillon complet</span>
                  )}
                </li>
              );
            })}
          </ul>
        ) : null}
        {running ? (
          <p className="m-0 text-xs text-subtle">
            Chaque article est rempli puis enregistré en brouillon, même s’il manque une information, et le suivant s’ouvre tout seul
            {ours.pauseSec ? ` après une pause de ${pauseLabel(ours.pauseSec)} (compte à rebours dans Vinted, bouton « Passer la pause »)` : ""}. Rien n’est publié. Garde
            cette page Vendia ouverte et ne touche pas l’onglet Vinted pendant la série. Si rien ne bouge,{" "}
            <button type="button" className="underline" onClick={() => start(ours.codes, ours.index, ours.id)}>
              rouvrir Vinted sur {ours.codes[ours.index]}
            </button>
            .
          </p>
        ) : null}
        {problem ? <p className="m-0 text-[#a1281b]">Problème : {problem}.</p> : null}
      </div>
    );
  }

  const chosen = items.filter((i) => picked.has(i.code));
  return (
    <div className="flex flex-col gap-2 rounded-md border border-line bg-sunken px-3 py-2.5 text-sm">
      <div className="flex flex-wrap items-center gap-3">
        <Button type="button" variant="primary" onClick={() => setOpen((o) => !o)} disabled={ext.kind === "checking"}>
          Mettre en brouillon en série…
        </Button>
        <span className="text-xs text-subtle">
          Les articles cochés passent dans Vinted l’un après l’autre et sont enregistrés en brouillon, même incomplets. Rien n’est publié : tu termines et
          publies toi-même depuis tes brouillons Vinted.
        </span>
        {noPhoto ? (
          <span className="basis-full text-xs text-warn-ink">
            Mis de côté : {plural(noPhoto, "article(s)")} sans aucune photo. Vinted n’enregistre pas une annonce sans photo, ajoute au moins une photo d’abord.
          </span>
        ) : null}
      </div>
      {open ? (
        <>
          <div className="flex gap-3 text-xs">
            <button type="button" className="underline" onClick={() => setPicked(new Set(items.map((i) => i.code)))}>
              Tout cocher
            </button>
            <button type="button" className="underline" onClick={() => setPicked(new Set())}>
              Tout décocher
            </button>
          </div>
          <ul className="m-0 flex max-h-80 list-none flex-col overflow-auto p-0">
            {items.map((i) => (
              <li key={i.code} className="border-b border-line last:border-0">
                <label className="flex cursor-pointer items-center gap-3 py-1.5">
                  <input
                    type="checkbox"
                    checked={picked.has(i.code)}
                    onChange={(e) =>
                      setPicked((p) => {
                        const n = new Set(p);
                        if (e.target.checked) n.add(i.code);
                        else n.delete(i.code);
                        return n;
                      })
                    }
                  />
                  {i.thumbUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={i.thumbUrl} alt="" className="h-8 w-8 rounded-sm object-cover" />
                  ) : null}
                  <span className="font-mono text-xs text-subtle">{i.code}</span>
                  <span className="truncate">{i.title}</span>
                  {i.missing?.length ? <span className="shrink-0 text-xs text-warn-ink">incomplet : manque {i.missing.join(", ")}</span> : null}
                </label>
              </li>
            ))}
          </ul>
          <div className="flex flex-wrap items-center gap-3">
            <label className="flex items-center gap-2 text-sm">
              Pause entre deux brouillons :
              <select
                value={pauseSec}
                onChange={(e) => {
                  setPauseSec(Number(e.target.value));
                  window.localStorage.setItem(PAUSE_STORE, e.target.value);
                }}
                className="h-[34px] rounded-md border border-line bg-surface px-2"
              >
                {PAUSES.map(([sec, label]) => (
                  <option key={sec} value={sec}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            {chosen.length > 1 ? (
              <span className="text-xs text-subtle">
                Environ {Math.max(1, Math.round((chosen.length * 12 + (chosen.length - 1) * pauseSec) / 60))} min pour {plural(chosen.length, "article(s)")}.
              </span>
            ) : null}
            <Button type="button" variant="primary" disabled={!chosen.length} onClick={() => start(chosen.map((i) => i.code), 0)}>
              Lancer la série ({plural(chosen.length, "article(s)")})
            </Button>
          </div>
        </>
      ) : null}
      {problem ? <p className="m-0 text-[#a1281b]">Problème : {problem}.</p> : null}
    </div>
  );
}
