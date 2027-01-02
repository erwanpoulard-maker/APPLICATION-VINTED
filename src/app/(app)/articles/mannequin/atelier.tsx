"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { dire } from "@/components/ui/toast";
import type { ArticleMannequin } from "@/lib/data/mannequin";
import { useExtension } from "@/components/extension/use-extension";
import type { SizeGuide } from "@/lib/sizing/jeans";
import { texteMannequin } from "@/lib/photos/mannequin";
import { plural } from "@/lib/text/plural";
import { AddPhotosButton } from "../add-photos-button";
import { jeterEnsemble } from "../jeter-ensemble";
import { EnvoiGemini } from "../../recherche/envoi-gemini";
import { MeasuresSheet } from "../../mesures/measures-sheet";
import { ajouter, demander, enregistrerPrompt, jeter, noter, regarder } from "./actions";

type Choix = { avant: string | null; arriere: string | null };

const PAR_APPEL = 12;
/** Une coche vaut pour l'article tel qu'il est : dès que ses images reviennent, elle tombe, et rien n'est refait par erreur. */
const cocheDe = (a: ArticleMannequin) => [a.id, a.dansAnnonce, a.demande?.at, ...a.apercus.map((x) => x.id)].join(" ");

/** Cocher, envoyer à votre Gemini, comparer avec la vraie photo, puis ajouter à l'annonce ou jeter. */
export function Atelier({ articles, prompt, page, choisis, guides }: { articles: ArticleMannequin[]; prompt: string; page: string; choisis: boolean; guides: SizeGuide[] | null }) {
  const [vues, setVues] = useState<Record<string, Choix>>({});
  const [coches, setCoches] = useState<ReadonlySet<string>>(new Set());
  const [cherche, setCherche] = useState(false);
  const [pasVus, setPasVus] = useState(0);
  const regardes = useRef(new Set<string>());
  const telephone = useExtension().kind === "phone";
  const choixDe = (a: ArticleMannequin): Choix => {
    const c = vues[a.id] ?? { avant: a.avant, arriere: a.arriere };
    // Une photo jetée entre-temps ne compte plus.
    const la = (id: string | null) => (a.photos.some((p) => p.id === id) ? id : null);
    return { avant: la(c.avant), arriere: la(c.arriere) };
  };
  const photosDe = (a: ArticleMannequin) => [choixDe(a).avant, choixDe(a).arriere].filter((id): id is string => !!id);

  const possibles = articles.filter((a) => !a.refus);
  const complet = (a: ArticleMannequin) => photosDe(a).length === 2;
  const neuf = (a: ArticleMannequin) => !a.apercus.length && !a.dansAnnonce && (!a.demande || a.demande.etat === "rate");
  /** « Tout sélectionner » : ceux qui ont la face et le dos, et pas encore d'image mannequin. */
  const aFaire = possibles.filter((a) => neuf(a) && complet(a));
  const sansDeux = possibles.filter((a) => neuf(a) && !complet(a)).length;
  const partants = possibles.filter((a) => coches.has(cocheDe(a)) && photosDe(a).length);
  const toutes = aFaire.length > 0 && aFaire.every((a) => coches.has(cocheDe(a)));

  /** Plusieurs photos possibles : Vendia les regarde, et garde la face et le dos où le vêtement est entier. */
  const regarderCeux = async (liste: ArticleMannequin[], decocher: boolean) => {
    const ids = liste.filter((a) => a.aRegarder && !vues[a.id] && !regardes.current.has(a.id)).map((a) => a.id);
    if (!ids.length) return;
    ids.forEach((id) => regardes.current.add(id));
    setCherche(true);
    let rates = 0;
    for (let k = 0; k < ids.length; k += PAR_APPEL) {
      const lot = ids.slice(k, k + PAR_APPEL);
      const r = await regarder(lot).catch(() => ({}) as Record<string, Choix>);
      rates += lot.filter((id) => !r[id]).length;
      // Une photo choisie à la main pendant ce temps reste choisie.
      setVues((v) => ({ ...r, ...v }));
      const incomplets = lot.filter((id) => r[id] && !(r[id].avant && r[id].arriere));
      if (decocher && incomplets.length) setCoches((c) => new Set([...c].filter((k) => !incomplets.includes(k.split(" ")[0]))));
    }
    setPasVus(rates);
    setCherche(false);
  };
  const basculer = (a: ArticleMannequin) => {
    const next = new Set(coches);
    if (!next.delete(cocheDe(a))) {
      next.add(cocheDe(a));
      void regarderCeux([a], false);
    }
    setCoches(next);
  };
  const toutBasculer = () => {
    if (toutes) return setCoches(new Set());
    // Un article dont aucune paire n'est devinée peut quand même en avoir une : Vendia la cherche aussi.
    const liste = possibles.filter((a) => neuf(a) && (complet(a) || (a.aRegarder && !regardes.current.has(a.id))));
    setCoches(new Set(liste.map(cocheDe)));
    void regarderCeux(liste, true);
  };

  // Arrivé avec des articles déjà cochés dans la liste : ils le restent ici.
  const depart = useRef(choisis);
  useEffect(() => {
    if (!depart.current) return;
    depart.current = false;
    toutBasculer();
  });

  /** Toucher une photo : elle devient l'avant, puis l'arrière, puis rien. */
  const toucher = (a: ArticleMannequin, id: string) => {
    const c = choixDe(a);
    const next: Choix = c.avant === id ? { avant: c.arriere, arriere: id } : c.arriere === id ? { ...c, arriere: null } : c.avant ? { ...c, arriere: id } : { ...c, avant: id };
    setVues({ ...vues, [a.id]: next });
  };

  return (
    <div className="grid gap-7">
      <MonPrompt depart={prompt} exemple={partants[0] ?? possibles[0] ?? null} />

      <div className="grid gap-3">
        {possibles.length ? (
          <label className="flex w-fit items-center gap-3 font-semibold">
            <input type="checkbox" checked={toutes} disabled={cherche} onChange={toutBasculer} />
            Tout sélectionner
          </label>
        ) : null}
        {cherche ? (
          <p className="ds-note" role="status">
            Vendia cherche la photo de face et la photo de dos en entier…
          </p>
        ) : pasVus ? (
          <p className="ds-note">{plural(pasVus, "article(s)")} sans vérification des photos : regardez les cadres bleus avant d’envoyer.</p>
        ) : sansDeux ? (
          <p className="ds-note">{plural(sansDeux, "article(s)")} sans photo de face ou de dos en entier.</p>
        ) : null}
        {telephone ? (
          <DepuisLeTelephone liste={(cherche ? [] : partants).map((a) => ({ id: a.id, photos: photosDe(a) }))} />
        ) : (
        <EnvoiGemini
          objets={(cherche ? [] : partants).map((a) => ({ id: a.id, nom: a.titre, source: "mannequin", photos: photosDe(a), texte: texteMannequin(prompt, a) }))}
          prompt={prompt}
          libelle="Créer les photos mannequin"
          geste="La création des photos mannequin"
          aLaMain={null}
          pour={articles.map((a) => a.id)}
          page={page}
        />
        )}
        <p className="ds-note">
          Vinted demande des photos prises par vous. Vos vraies photos restent donc devant, et l’image porte la mention « créée par IA ». Une annonce peut quand même être refusée : essayez d’abord sur une ou deux.
        </p>
      </div>

      <ul className="m-0 grid list-none p-0">
        {articles.map((a) => (
          <Ligne key={a.id} a={a} guides={guides} ouvert={choisis} coche={!a.refus && coches.has(cocheDe(a))} basculer={() => basculer(a)} choix={choixDe(a)} toucher={(id) => toucher(a, id)} />
        ))}
      </ul>
    </div>
  );
}

/** Le téléphone n'a pas l'extension : il garde la demande, et le PC l'envoie à Gemini. */
function DepuisLeTelephone({ liste }: { liste: { id: string; photos: string[] }[] }) {
  const [enCours, start] = useTransition();
  const [erreur, setErreur] = useState<string | null>(null);
  return (
    <div className="grid gap-2">
      <Button
        variant="primary"
        className="w-full"
        disabled={enCours || !liste.length}
        onClick={() =>
          start(async () => {
            const r = await demander(liste).catch(() => ({ error: "Connexion perdue, réessayez." }));
            setErreur(r.error ?? null);
            if (!r.error) dire("C’est noté. Votre PC s’en charge.");
          })
        }
      >
        {liste.length ? `Créer les photos mannequin (${liste.length})` : "Cochez un article"}
      </Button>
      <p className="ds-note">Votre PC les crée avec votre Gemini : laissez Chrome ouvert sur Vendia. S’il est éteint, elles se feront à la prochaine ouverture.</p>
      {erreur ? (
        <p role="alert" className="ds-note text-danger">
          {erreur}
        </p>
      ) : null}
    </div>
  );
}

const DEMANDE = {
  attente: "En attente de votre PC : ouvrez Vendia dans Chrome.",
  cours: "Votre PC crée les images avec Gemini.",
  rate: "Gemini n’a pas rendu d’image. Cochez l’article pour réessayer.",
};

function Ligne({ a, guides, ouvert, coche, basculer, choix, toucher }: { a: ArticleMannequin; guides: SizeGuide[] | null; ouvert: boolean; coche: boolean; basculer: () => void; choix: Choix; toucher: (id: string) => void }) {
  const router = useRouter();
  const [enCours, start] = useTransition();
  const [erreur, setErreur] = useState<string | null>(null);
  const encadrees = [choix.avant, choix.arriere].filter((id): id is string => !!id);
  const jeterPlat = () => start(async () => setErreur((await jeterEnsemble(a.id, encadrees)).error ?? null));
  const faire = (apercuId: string, geste: (id: string, apercuId: string) => Promise<{ error?: string }>, mot: string) =>
    start(async () => {
      const r = await geste(a.id, apercuId).catch(() => ({ error: "Connexion perdue, réessayez." }));
      setErreur(r.error ?? null);
      if (!r.error) dire(mot);
    });
  const mesures = a.mesures.map((m) => `${m.label} ${String(m.cm).replace(".", ",")} cm`).join(", ");
  // Décidé à l'arrivée : la saisie ne se referme pas sous les doigts dès que la première longueur est enregistrée.
  const [deplie] = useState(ouvert && !mesures);

  return (
    <li className="grid gap-4 border-t border-line py-5 md:grid-cols-2 md:gap-8">
      <div className="grid content-start gap-3">
        <div className="flex items-start gap-3">
          <input type="checkbox" className="mt-1 shrink-0" checked={coche} disabled={!!a.refus} onChange={basculer} aria-label={`Créer la photo mannequin de ${a.titre}`} />
          <div className="min-w-0">
            <h2 className="m-0 text-lg font-bold leading-tight">
              <Link href={`/articles/${encodeURIComponent(a.code)}`} className="no-underline hover:underline">
                {a.numero ? `${a.numero} · ` : ""}
                {a.titre}
              </Link>
            </h2>
            <p className="ds-note mt-1">{a.refus ?? ([a.taille, mesures].filter(Boolean).join(" · ") || "Sans mesures : la coupe sera devinée.")}</p>
            {!a.refus && !mesures && a.taille ? <p className="ds-note">Sans mesures : la coupe sera devinée.</p> : null}
          </div>
        </div>
        {a.demande ? (
          <p className="ds-averifier" role="status">
            {DEMANDE[a.demande.etat]}{" "}
            {a.demande.etat === "attente" ? (
              <button type="button" className="rv-lien" disabled={enCours} onClick={() => start(() => noter([a.id], "oublier"))}>
                Annuler
              </button>
            ) : null}
          </p>
        ) : null}
        {a.refus || (choix.avant && choix.arriere) ? null : coche ? (
          <p className="ds-averifier">Une seule photo part : Gemini inventera l’autre côté.</p>
        ) : (
          <p className="ds-note">Il manque la photo {choix.avant ? "de dos" : choix.arriere ? "de face" : "de face et de dos"} en entier.</p>
        )}
        {a.refus ? null : (
          <ul className="m-0 flex list-none flex-wrap gap-2 p-0">
            {a.photos.map((p, i) => {
              const role = p.id === choix.avant ? "Avant" : p.id === choix.arriere ? "Arrière" : null;
              return (
                <li key={p.id} className="w-20">
                  <button
                    type="button"
                    aria-pressed={!!role}
                    aria-label={`Photo ${i + 1}${role ? `, ${role.toLowerCase()}` : ", pas envoyée"}`}
                    onClick={() => toucher(p.id)}
                    className={`block aspect-[3/4] w-full bg-placeholder p-0 ${role ? "outline-4 -outline-offset-4 outline-pin" : ""}`}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element -- lien signé temporaire */}
                    {p.url ? <img src={p.url} alt="" className="size-full object-cover" /> : null}
                  </button>
                  <span className="mt-1 block text-sm">{role ?? <>&nbsp;</>}</span>
                </li>
              );
            })}
          </ul>
        )}
        <details open={deplie}>
          <summary className="cursor-pointer font-semibold">Mesures et taille</summary>
          <MeasuresSheet
            seul
            guides={guides}
            onSaved={() => router.refresh()}
            rows={[{ id: a.id, code: a.code, numero: a.numero, title: a.titre, category: null, categoryKnown: !!a.categoryKey, categoryKey: a.categoryKey, brand: a.marque, size: a.taille, thumbUrl: null, fields: a.champs, values: a.valeurs }]}
          />
        </details>
        {/* Sans photo ou avec un seul côté, on l'ajoute ici, sans ouvrir la fiche. */}
        {(!a.refus || !a.photos.length) && !(choix.avant && choix.arriere) ? <AddPhotosButton itemId={a.id} onDone={() => router.refresh()} /> : null}
      </div>

      {a.apercus.length ? (
        <div className="grid content-start gap-6">
          {a.apercus.map((x) => (
            <div key={x.id} className="grid content-start gap-3 sm:grid-cols-[200px_minmax(0,1fr)] sm:gap-5">
              {x.url ? (
                <a href={x.url} target="_blank" rel="noreferrer" className="block w-full max-w-[200px]">
                  {/* eslint-disable-next-line @next/next/no-img-element -- lien signé temporaire */}
                  <img src={x.url} alt={`Image mannequin créée par IA de ${a.titre}`} className="w-full bg-placeholder" />
                </a>
              ) : null}
              <div className="grid content-start gap-3">
                {x.differences === null ? (
                  <p className="ds-averifier">Vendia n’a pas pu contrôler cette image. Comparez-la avec vos photos.</p>
                ) : x.differences.length ? (
                  <div className="ds-averifier">
                    <b>À vérifier, le vêtement semble différent :</b>
                    <ul className="m-0 list-disc pl-5">
                      {x.differences.map((d) => (
                        <li key={d}>{d}</li>
                  ))}
                </ul>
              </div>
            ) : (
              <p className="ds-note">Vendia ne voit pas de différence. Comparez vous-même avant d’ajouter.</p>
            )}
            <div className="ds-boutons">
              <Button variant="primary" disabled={enCours} onClick={() => faire(x.id, ajouter, "Ajoutée à la fin des photos de l’article.")}>
                Ajouter à l’annonce
              </Button>
              <button type="button" className="rv-lien" disabled={enCours} onClick={() => faire(x.id, jeter, "Image jetée.")}>
                Jeter
              </button>
            </div>
          </div>
        </div>
          ))}
          <p className="ds-note">Pour refaire, cochez l’article.</p>
        </div>
      ) : a.dansAnnonce ? (
        <div className="grid content-start justify-items-start gap-3">
          <p className="ds-note">La photo mannequin est dans l’annonce, après les vraies. Cochez l’article pour en refaire une.</p>
          {encadrees.length ? (
            <>
              <Button disabled={enCours} onClick={jeterPlat}>
                Jeter {encadrees.length > 1 ? `les ${plural(encadrees.length, "photo(s)")} encadrées` : "la photo encadrée"}
              </Button>
              <p className="ds-note">Les photos à plat ne servent plus ? Touchez-les pour les encadrer, puis jetez-les. Les autres restent dans l’annonce.</p>
            </>
          ) : null}
        </div>
      ) : null}
      {erreur ? (
        <p role="alert" className="ds-note text-danger md:col-span-2">
          {erreur}
        </p>
      ) : null}
    </li>
  );
}

function MonPrompt({ depart, exemple }: { depart: string; exemple: ArticleMannequin | null }) {
  const [texte, setTexte] = useState(depart);
  const [erreur, setErreur] = useState<string | null>(null);
  const [enCours, start] = useTransition();
  const mesures = exemple ? texteMannequin("", exemple).trim() : "";
  return (
    <details className="border-y border-line py-3">
      <summary className="cursor-pointer font-semibold">Mon prompt mannequin</summary>
      <form
        className="ds-prompt mt-4"
        onSubmit={(e) => {
          e.preventDefault();
          start(async () => {
            const r = await enregistrerPrompt(texte).catch(() => ({ error: "Connexion perdue : ce n’est pas enregistré." }));
            setErreur(r.error ?? null);
            if (!r.error) dire("Prompt enregistré.");
          });
        }}
      >
        <label htmlFor="prompt-mannequin">Ce que Gemini doit faire</label>
        <textarea id="prompt-mannequin" rows={10} maxLength={8000} value={texte} onChange={(e) => setTexte(e.target.value)} />
        <p className="ds-note">Envoyé mot pour mot. Vendia ajoute seulement à la fin ce qu’il sait du vêtement{exemple ? `, par exemple pour « ${exemple.titre} » :` : "."}</p>
        {mesures ? <p className="ds-note whitespace-pre-line">{mesures}</p> : null}
        <div className="ds-boutons">
          <Button type="submit" variant="primary" disabled={enCours || !texte.trim() || texte === depart}>
            {texte === depart ? "Enregistré" : "Enregistrer"}
          </Button>
        </div>
        {erreur ? (
          <p role="alert" className="ds-note text-danger">
            {erreur}
          </p>
        ) : null}
      </form>
    </details>
  );
}
