"use client";

import { Fragment, useEffect, useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { Button, ButtonLink } from "@/components/ui/button";
import { cn } from "@/components/ui/cn";
import { dire } from "@/components/ui/toast";
import { useEnvoi } from "@/components/extension/envoi-vinted";
import { useExtension } from "@/components/extension/use-extension";
import { Vignette } from "@/components/revers/photo";
import { formatCentsShort } from "@/lib/money";
import { serieDepassee } from "@/lib/domain/draft-series";
import { readVintedDrafts, type VintedDraft } from "@/lib/extension/bridge";
import { direPause, garderPause, lirePause, PAUSE_DEFAUT, PAUSES } from "@/lib/extension/serie";
import { direManque } from "@/lib/revers/etapes";
import type { Piece } from "@/lib/revers/piece";
import { plural } from "@/lib/text/plural";
import { moveItem } from "../articles/status-actions";
import { Brouillon } from "./brouillon";

export interface SeriesItem extends Pick<Piece, "id" | "code" | "numero" | "titre" | "taille" | "prix" | "img" | "mini"> {
  /** Ce qui manque encore : l'article part quand même, Vinted gardera un brouillon incomplet. */
  missing?: string[];
}

const sansAbonnement = () => () => {};

/**
 * À publier : on coche les articles, Vendia les passe à l'extension un par un, et Vinted se remplit.
 * Ce sont des brouillons : la personne les relit et clique elle-même sur « Ajouter ».
 */
export function DraftSeries({ items, noPhoto = 0, coches = [] }: { items: SeriesItem[]; noPhoto?: number; coches?: string[] }) {
  const ext = useExtension();
  const envoi = useEnvoi();
  // Rien n'est coché d'avance, sauf ce qu'on a choisi dans le tableau des articles.
  const [picked, setPicked] = useState<Set<string>>(() => new Set(coches));
  const pauseGardee = useSyncExternalStore(sansAbonnement, lirePause, () => PAUSE_DEFAUT);
  const [pauseChoisie, setPauseSec] = useState<number | null>(null);
  const pauseSec = pauseChoisie ?? pauseGardee;
  const [probleme, setProbleme] = useState<string | null>(null);
  const [summary, setSummary] = useState<Record<string, VintedDraft> | null>(null);

  const titleOf = (code: string) => items.find((i) => i.code === code)?.titre ?? envoi.nomDe(code) ?? code;
  // Une série dont tous les articles sont déjà en vente ou vendus ne compte plus.
  const ours = envoi.serie && !serieDepassee(envoi.serie, items.map((i) => i.code)) ? envoi.serie : null;
  const running = !!ours && envoi.enCours;
  const finished = !!ours && envoi.finie;
  useEffect(() => {
    if (finished && ours) void readVintedDrafts(ours.codes).then(setSummary);
  }, [finished, ours]);

  const start = (codes: string[], index: number, id?: string) => void envoi.lancer(codes.map((code) => ({ code, titre: titleOf(code) })), index, id);

  /** Il a publié ses brouillons sur Vinted : on note tout en vente ici, avec un retour en arrière. */
  const router = useRouter();
  const [notant, setNotant] = useState(false);
  async function toutPublie(codes: string[]) {
    const ids = codes.flatMap((c) => items.find((i) => i.code === c)?.id ?? []);
    setNotant(true);
    const erreurs = (await Promise.all(ids.map((id) => moveItem(id, "publie")))).filter((r) => r.error).length;
    setNotant(false);
    if (erreurs) return setProbleme(`${plural(erreurs, "article(s)")} non notés en vente, réessayez`);
    oublier();
    router.refresh();
    dire(`${plural(ids.length, "article(s)")} en vente`, async () => {
      await Promise.all(ids.map((id) => moveItem(id, "pret")));
      router.refresh();
    });
  }
  function oublier() {
    envoi.oublier();
    setSummary(null);
    setProbleme(null);
    setPicked(new Set());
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
              ? "Gardez Vendia ouvert et ne touchez pas à l’onglet Vinted. Vous pouvez changer de page ici. Rien n’est publié."
              : ours
                ? `${ours.index ? `${plural(ours.index, "brouillon(s)")} déjà sur Vinted, il en reste` : "Il reste"} ${ours.total - ours.index} à préparer. Reprenez quand vous voulez.`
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
                      <Vignette src={i.mini} className={cn("rv-revers", fait && "rv-fait")} />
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
              <Button type="button" onClick={() => void envoi.arreter()}>
                Arrêter la série
              </Button>
              <span aria-live="polite">{envoi.preparation ?? (ours.pauseSec ? `Une pause de ${direPause(ours.pauseSec)} entre deux, le compte à rebours est dans Vinted.` : "Le suivant s’ouvre tout seul.")}</span>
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
                  garderPause(Number(e.target.value));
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
        {(probleme ?? envoi.panne) ? (
          <p role="alert" className="mt-4! font-bold text-danger">
            Problème : {probleme ?? envoi.panne}.
          </p>
        ) : null}
      </div>
      {montre ? <Brouillon key={montre.code} item={montre} remplir={running} manqueVinted={summary?.[montre.code]?.missing} /> : null}
    </div>
  );
}
