"use client";

import { Fragment, useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { Button, ButtonLink } from "@/components/ui/button";
import { cn } from "@/components/ui/cn";
import { dire } from "@/components/ui/toast";
import { Vetement } from "@/components/revers/vetement";
import { formatCentsShort } from "@/lib/money";
import { teinte } from "@/lib/revers/champs";
import { serieDepassee } from "@/lib/domain/draft-series";
import { direManque } from "@/lib/revers/etapes";
import type { Piece } from "@/lib/revers/piece";
import { plural } from "@/lib/text/plural";
import { moveItem } from "../articles/status-actions";
import { Brouillon } from "./brouillon";
import { VINTED_SELL_URL } from "@/lib/extension/listing";
import { askExtension, readVintedDrafts, toJpegDataUrl, type VintedDraft, shopForExtension } from "@/lib/extension/bridge";
import { useExtension } from "@/components/extension/use-extension";
import { loadVintedListing } from "./serie-actions";

export interface SeriesItem extends Pick<Piece, "id" | "code" | "numero" | "titre" | "taille" | "prix" | "champ" | "img" | "aDetourer"> {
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
const PAUSE_DEFAUT = 90;
const savedPause = () => {
  // Rien de choisi (null) n'est pas « aucune pause » (0).
  const brut = window.localStorage.getItem(PAUSE_STORE);
  const v = brut === null ? NaN : Number(brut);
  return PAUSES.some(([s]) => s === v) ? v : PAUSE_DEFAUT;
};
const sansAbonnement = () => () => {};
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
  // Rien n'est coché d'avance : on publie ceux qu'on choisit, les autres attendent.
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [series, setSeries] = useState<ExtSeries | null>(null);
  const [mine, setMine] = useState<string | null>(savedSeriesId);
  const pauseGardee = useSyncExternalStore(sansAbonnement, savedPause, () => PAUSE_DEFAUT);
  const [pauseChoisie, setPauseSec] = useState<number | null>(null);
  const pauseSec = pauseChoisie ?? pauseGardee;
  const [preparing, setPreparing] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const sent = useRef<string | null>(null);
  const [summary, setSummary] = useState<Record<string, VintedDraft> | null>(null);

  const titleOf = useCallback((code: string) => items.find((i) => i.code === code)?.titre ?? code, [items]);

  /** Prépare l'article n° index de la série et le passe à l'extension. */
  const sendItem = useCallback(async (s: ExtSeries) => {
    const key = `${s.id}:${s.index}`;
    if (sent.current === key) return;
    sent.current = key;
    const code = s.codes[s.index];
    const nom = `« ${titleOf(code)} »`;
    setProblem(null);
    try {
      setPreparing(`Préparation de ${nom}…`);
      const data = await loadVintedListing(code);
      if (!data) throw new Error(`${nom} introuvable dans Vendia`);
      const photos: string[] = [];
      for (const [i, url] of data.photoUrls.entries()) {
        setPreparing(`Préparation de ${nom} : photo ${i + 1}/${data.photoUrls.length}…`);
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
  }, [titleOf]);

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

  const ours = series && mine && series.id === mine && !serieDepassee(series, items.map((i) => i.code)) ? series : null;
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

  /** Il a publié ses brouillons sur Vinted : on note tout en vente ici, avec un retour en arrière. */
  const router = useRouter();
  const [notant, setNotant] = useState(false);
  async function toutPublie(codes: string[]) {
    const ids = codes.flatMap((c) => items.find((i) => i.code === c)?.id ?? []);
    setNotant(true);
    const erreurs = (await Promise.all(ids.map((id) => moveItem(id, "publie")))).filter((r) => r.error).length;
    setNotant(false);
    if (erreurs) return setProblem(`${plural(erreurs, "article(s)")} non notés en vente, réessayez`);
    oublier();
    router.refresh();
    dire(`${plural(ids.length, "article(s)")} en vente`, async () => {
      await Promise.all(ids.map((id) => moveItem(id, "pret")));
      router.refresh();
    });
  }
  function oublier() {
    window.localStorage.removeItem(STORE);
    setMine(null);
    setSummary(null);
    sent.current = null;
  }

  const [vu, setVu] = useState<string | null>(null);
  const chosen = items.filter((i) => picked.has(i.code));
  const enCours = ours && !finished ? ours.codes[ours.index] : null;
  const montre = items.find((i) => i.code === (running ? enCours : vu)) ?? items[0];
  const horsPc = ext.kind === "phone" || ext.kind === "browser" || ext.kind === "missing";
  const minutes = Math.max(1, Math.round((chosen.length * 12 + (chosen.length - 1) * pauseSec) / 60));

  const complets = items.filter((i) => !i.missing?.length);
  const tousCoches = complets.length > 0 && complets.every((i) => picked.has(i.code));
  const groupes = [
    { cle: "prets", titre: plural(complets.length, "article(s) prêt(s)"), items: complets },
    { cle: "incomplets", titre: `${plural(items.length - complets.length, "article(s)")} à compléter : vous pouvez les envoyer quand même`, items: items.filter((i) => i.missing?.length) },
  ].filter((g) => g.items.length);

  const titre = !ours
    ? "À publier sur Vinted"
    : finished
      ? "À vous de publier"
      : ours.stopped
        ? `Série arrêtée à ${ours.index + 1} sur ${ours.total}`
        : `Brouillon ${ours.index + 1} sur ${ours.total}`;

  const etat = (code: string) => {
    if (!ours || !ours.codes.includes(code)) return null;
    const rang = ours.codes.indexOf(code);
    if (rang === ours.index && !ours.stopped) return "En cours";
    if (rang >= ours.index) return null;
    const d = summary?.[code];
    if (finished && summary && !d) return "Pas de brouillon";
    return d?.missing.length ? "À finir sur Vinted" : "En brouillon";
  };

  return (
    <div className="rv-envoi rv-plein">
      <div className="rv-g">
        <h1>{titre}</h1>
        <p>
          {finished
            ? "Les brouillons sont dans votre compte Vinted. Relisez-les et cliquez sur « Ajouter ». Ensuite, dites-le ici."
            : running
              ? "Gardez cette page ouverte et ne touchez pas à l’onglet Vinted. Rien n’est publié."
              : horsPc
                ? "Vendia remplit, vous relisez et vous publiez. Rien ne part sans vous."
                : "Cochez ceux que vous voulez publier maintenant, les autres attendent. Vendia remplit Vinted, vous relisez et vous publiez."}
        </p>
        <ol className="rv-queue">
          {groupes.map((g) => (
            <Fragment key={g.cle}>
              <li className="rv-sorte">
                <b>{g.titre}</b>
                {!ours && !horsPc && g.cle === "prets" && complets.length > 1 ? (
                  <button type="button" className="rv-lien" onClick={() => setPicked((p) => new Set(tousCoches ? [...p].filter((c) => !complets.some((i) => i.code === c)) : [...p, ...complets.map((i) => i.code)]))}>
                    {tousCoches ? "Tout décocher" : "Tout cocher"}
                  </button>
                ) : null}
              </li>
              {g.items.map((i) => {
                const e = etat(i.code);
                const fait = e === "En brouillon" || e === "À finir sur Vinted";
                return (
                  <li key={i.code} className={cn(i.code === enCours && running && "rv-la", montre?.code === i.code && "rv-vu")}>
                    {!ours && !horsPc ? (
                      <input
                        type="checkbox"
                        aria-label={`Mettre ${i.titre} dans la série`}
                        checked={picked.has(i.code)}
                        onChange={(ev) =>
                          setPicked((p) => {
                            const n = new Set(p);
                            if (ev.target.checked) n.add(i.code);
                            else n.delete(i.code);
                            return n;
                          })
                        }
                      />
                    ) : null}
                    <button type="button" className="rv-ligne" onClick={() => setVu(i.code)} aria-pressed={montre?.code === i.code}>
                      <span className="rv-c rv-revers" style={{ ...teinte(i.champ), "--f": fait ? "24px" : "0px", "--rev": "var(--color-ink)" } as React.CSSProperties}>
                        <Vetement piece={i} />
                      </span>
                      <span className="rv-n">
                        {i.titre}
                        <small>
                          {i.missing?.length
                            ? `Manque ${direManque(i.missing)}`
                            : [i.numero && `N° ${i.numero}`, i.taille, i.prix ? `${formatCentsShort(i.prix)} €` : null].filter(Boolean).join(", ")}
                        </small>
                      </span>
                    </button>
                    {e ? <span className="rv-s">{e}</span> : null}
                  </li>
                );
              })}
            </Fragment>
          ))}
        </ol>
        {noPhoto ? (
          <p className="mb-5!">
            {plural(noPhoto, "article(s)")} sans aucune photo {noPhoto > 1 ? "restent" : "reste"} de côté : Vinted n’enregistre pas une annonce sans photo.
          </p>
        ) : null}

        {horsPc ? (
          <div className="rv-suivre">
            {ext.kind === "missing" ? (
              <>
                <ButtonLink href="/extension" variant="primary">
                  Installer l’extension
                </ButtonLink>
                <span>C’est elle qui remplit Vinted à votre place. Une seule fois, 5 minutes.</span>
              </>
            ) : (
              <span>La série se lance depuis l’ordinateur, dans Chrome, avec l’extension Vendia.</span>
            )}
          </div>
        ) : finished && ours ? (
          <div className="rv-suivre">
            <Button type="button" variant="primary" disabled={notant} onClick={() => toutPublie(ours.codes.filter((c) => !summary || summary[c]))}>
              {notant ? "Un instant…" : "Je les ai publiés"}
            </Button>
            <button type="button" className="rv-lien" onClick={oublier}>
              Pas encore, nouvelle série
            </button>
          </div>
        ) : ours?.stopped ? (
          <div className="rv-suivre">
            <Button type="button" variant="primary" onClick={() => start(ours.codes, ours.index, ours.id)}>
              Reprendre à {titleOf(ours.codes[ours.index])}
            </Button>
            <button type="button" className="rv-lien" onClick={oublier}>
              Nouvelle série
            </button>
          </div>
        ) : ours ? (
          <>
            <div className="rv-avance" aria-hidden="true">
              <i style={{ transform: `scaleX(${ours.index / ours.total})` }} />
            </div>
            <div className="rv-suivre">
              <Button type="button" onClick={stop}>
                Arrêter la série
              </Button>
              <span aria-live="polite">{preparing ?? (ours.pauseSec ? `Une pause de ${pauseLabel(ours.pauseSec)} entre deux, le compte à rebours est dans Vinted.` : "Le suivant s’ouvre tout seul.")}</span>
              <button type="button" className="rv-lien" onClick={() => start(ours.codes, ours.index, ours.id)}>
                Rien ne bouge ? Rouvrir Vinted
              </button>
            </div>
          </>
        ) : (
          <div className="rv-suivre">
            <Button type="button" variant="primary" disabled={!chosen.length || ext.kind === "checking"} onClick={() => start(chosen.map((i) => i.code), 0)}>
              {chosen.length ? `Préparer ${plural(chosen.length, "brouillon(s)")}` : "Préparer les brouillons"}
            </Button>
            <label>
              Pause entre deux
              <select
                value={pauseSec}
                onChange={(e) => {
                  setPauseSec(Number(e.target.value));
                  window.localStorage.setItem(PAUSE_STORE, e.target.value);
                }}
              >
                {PAUSES.map(([sec, label]) => (
                  <option key={sec} value={sec}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            {chosen.length > 1 ? <span>Environ {minutes} min en tout.</span> : null}
          </div>
        )}
        {problem ? (
          <p role="alert" className="mt-4! font-bold text-danger">
            Problème : {problem}.
          </p>
        ) : null}
      </div>
      {montre ? <Brouillon key={montre.code} item={montre} remplir={running} manqueVinted={summary?.[montre.code]?.missing} /> : null}
    </div>
  );
}
