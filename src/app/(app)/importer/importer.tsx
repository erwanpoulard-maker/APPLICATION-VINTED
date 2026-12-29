"use client";

import { useEffect, useMemo, useRef, useState, useTransition, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { cleNumero, direSuite, numerosEnDouble, proposerNumero, proposerSuite } from "@/lib/domain/numero";
import {
  movePhoto,
  newGroupFrom,
  numeroter,
  restorePhoto,
  setMain,
  splitAt,
  toutReunir,
  trashMany,
  viser,
  type EditableGroup,
  type GroupingState,
} from "@/lib/photos/group-edit";
import { aRanger, chronologie } from "@/lib/photos/seance";
import { useWakeLock } from "@/lib/photos/wake-lock";
import type { Piece } from "@/lib/revers/piece";
import { plural } from "@/lib/text/plural";
import { whenFr } from "@/lib/text/when";
import { Avance, BarreGarder, BarreRanger, ECARTER, NOUVEAU, Recherche } from "./barre";
import type { Atelier, Visee } from "./casier";
import { Depart, useDefilement, useLacher } from "./depot";
import { Options, useRetouche } from "./options";
import { Resultat } from "./resultat";
import { useEnregistrer, type Enregistre } from "./use-enregistrer";
import { useSeance, type Seance } from "./use-seance";
import { direArticle, etiquette, nommer, Vetement } from "./vetement";
import { Visionneuse, type Geste } from "./visionneuse";

const AUCUNE: ReadonlySet<string> = new Set();
const memeEndroit = (a: Visee | null, b: Visee | null) => a?.vers === b?.vers && a?.avant === b?.avant && a?.fin === b?.fin;

/** Importer : on pose ses photos, Vendia fait un cadre par vêtement, on corrige, on enregistre. */
export function Importer({
  pieces,
  marques,
  numerote,
  aujourdhui,
}: {
  pieces: Piece[];
  marques: string[];
  /** Faux tant que la base ne sait pas garder les numéros. */
  numerote: boolean;
  aujourdhui: string;
}) {
  const s = useSeance();
  const router = useRouter();
  const [relit, relire] = useTransition();
  const [resultat, setResultat] = useState<Enregistre | null>(null);
  const [retouche, setRetouche] = useRetouche();
  const { envoi, erreur, enregistrer } = useEnregistrer(s, retouche, (fait) => {
    setResultat(fait);
    window.scrollTo({ top: 0 });
    relire(() => router.refresh());
  });
  useWakeLock(s.etape !== null || envoi !== null);

  const parcourir = useRef<HTMLInputElement>(null);
  const appareil = useRef<HTMLInputElement>(null);
  const recevoir = (fichiers: File[], prises = false) => {
    if (!fichiers.length) return;
    setResultat(null);
    void s.ajouter(fichiers, { prises });
  };
  const survol = useLacher(recevoir, envoi !== null);
  useDefilement();

  // De retour sur la page : les articles ont pu changer, et le dernier résultat a fait son temps.
  const quittee = useRef(false);
  useEffect(() => {
    if (quittee.current) {
      router.refresh();
      queueMicrotask(() => setResultat((r) => (r && Date.now() - r.heure > 600_000 ? null : r)));
    }
    quittee.current = false;
    return () => {
      quittee.current = true;
    };
  }, [router]);

  const vide = !s.photos.length && !s.etape;
  const options = <Options marque={s.marque} changerMarque={s.changerMarque} marques={marques} retouche={retouche} changerRetouche={setRetouche} />;
  return (
    <div className="rv-plein rv-import">
      <input
        ref={parcourir}
        type="file"
        multiple
        hidden
        accept=".heic,.heif,.jpg,.jpeg,.png,image/*"
        onChange={(e) => {
          recevoir([...(e.target.files ?? [])]);
          e.target.value = "";
        }}
      />
      <input
        ref={appareil}
        type="file"
        hidden
        accept="image/*"
        capture="environment"
        onChange={(e) => {
          recevoir([...(e.target.files ?? [])], true);
          e.target.value = "";
        }}
      />
      {!vide ? (
        <EnSeance
          s={s}
          pieces={pieces}
          numerote={numerote}
          envoi={envoi}
          erreur={erreur}
          enregistrer={() => void enregistrer()}
          choisir={() => parcourir.current?.click()}
          prendre={() => appareil.current?.click()}
        >
          {options}
        </EnSeance>
      ) : resultat ? (
        <Resultat fait={resultat} pieces={pieces} aujourdhui={aujourdhui} attente={relit} encore={() => setResultat(null)} />
      ) : (
        <>
          <header className="rv-tete">
            <h1>Importer des photos</h1>
          </header>
          {s.retrouvee ? (
            <section className="rv-dedans rv-reprise">
              <p>
                <b>Une séance vous attend.</b> {plural(s.retrouvee.photos.length, "photo(s)")}
                {s.retrouvee.grouping.groups.length ? `, ${plural(s.retrouvee.grouping.groups.length, "vêtement(s)")}` : ""}, {whenFr(new Date(s.retrouvee.savedAt))}. Rien n’est encore enregistré.
              </p>
              <Button variant="primary" onClick={() => s.reprendre(s.retrouvee!)}>
                La reprendre
              </Button>
              <button type="button" className="rv-lien" onClick={s.abandonner}>
                L’abandonner
              </button>
            </section>
          ) : null}
          <Depart survol={survol} mot={s.refus ?? (s.laissees || null)} choisir={() => parcourir.current?.click()} prendre={() => appareil.current?.click()} />
          <div className="rv-dedans">{options}</div>
        </>
      )}
      {survol && (resultat || !vide) ? <p className="rv-lachez">Lâchez vos photos, elles s’ajoutent {vide ? "à une nouvelle séance" : "à celles-ci"}</p> : null}
    </div>
  );
}

/** La séance : ce que Vendia a rangé, et tout ce qu'on peut y corriger. */
function EnSeance({
  s,
  pieces,
  numerote,
  envoi,
  erreur,
  enregistrer,
  choisir,
  prendre,
  children,
}: {
  s: Seance;
  pieces: Piece[];
  numerote: boolean;
  envoi: Parameters<typeof BarreGarder>[0]["envoi"];
  erreur: string | null;
  enregistrer: () => void;
  choisir: () => void;
  prendre: () => void;
  /** Les réglages, après les vêtements. */
  children: ReactNode;
}) {
  const [coches, setCoches] = useState(AUCUNE);
  const [glissee, setGlissee] = useState<string | null>(null);
  const [visee, setVisee] = useState<Visee | null>(null);
  const [grande, setGrande] = useState<string | null>(null);
  const [sansEux, setSansEux] = useState(false);
  const derniere = useRef<string | null>(null);

  const { groups, trash } = s.rangement;
  const photos = useMemo(() => new Map(s.photos.map((p) => [p.id, p])), [s.photos]);
  const articles = useMemo(() => new Map(pieces.map((p) => [p.id, p])), [pieces]);
  const ordre = groups.flatMap((g) => g.photoIds);
  const selection = ordre.filter((id) => coches.has(id));
  const enMain = glissee && !coches.has(glissee) ? [glissee] : selection;
  const nom = (g: EditableGroup) => nommer(g, articles);

  useEffect(() => {
    if (!coches.size || grande) return;
    const touche = (e: KeyboardEvent) => e.key === "Escape" && setCoches(AUCUNE);
    window.addEventListener("keydown", touche);
    return () => window.removeEventListener("keydown", touche);
  }, [coches, grande]);

  /** Range ces photos ailleurs. À côté des photos de son propre vêtement, rien ne change. */
  const ranger = (ids: string[], v: Visee) => {
    setCoches(AUCUNE);
    setGlissee(null);
    setVisee(null);
    if (!ids.length) return;
    const dites = (mot: string) => plural(ids.length, `photo(s) ${mot}(s)`);
    if (v.vers === NOUVEAU) return s.changer((r) => newGroupFrom(r, ids), "Nouveau vêtement");
    if (v.vers === ECARTER) return s.changer((r) => trashMany(r, ids), dites("écartée"));
    const vers = groups.find((g) => g.key === v.vers);
    if (!vers) return;
    const dejaLa = ids.every((id) => vers.photoIds.includes(id));
    if (dejaLa && !v.avant && !v.fin) return;
    const avant = v.avant ? vers.photoIds.slice(vers.photoIds.indexOf(v.avant)).find((id) => !ids.includes(id)) : undefined;
    s.changer((r) => ids.reduce((x, id) => movePhoto(x, id, vers.key, avant), r), dejaLa ? undefined : `${dites("rangée")} avec ${nom(vers)}`);
  };

  const atelier: Atelier = {
    photos,
    choisies: coches,
    glissee,
    visee,
    voir: setGrande,
    choisir: (id, plage) => {
      const [a, b] = [ordre.indexOf(derniere.current ?? ""), ordre.indexOf(id)];
      const suite = new Set(coches);
      if (plage && a >= 0) ordre.slice(Math.min(a, b), Math.max(a, b) + 1).forEach((x) => suite.add(x));
      else if (!suite.delete(id)) suite.add(id);
      derniere.current = id;
      setCoches(suite);
    },
    glisser: (id) => {
      setGlissee(id);
      if (!id) setVisee(null);
    },
    viser: (v) => setVisee((x) => (memeEndroit(x, v) ? x : v)),
    deposer: (id, v) => ranger(coches.has(id) ? selection : [id], v),
  };

  // Les numéros : Vendia propose la suite, la personne la garde ou tape les siens.
  const premier = useMemo(() => proposerNumero(pieces), [pieces]);
  const idees = (r: GroupingState) => {
    const libres = r.groups.filter((g) => !g.targetItemId);
    const suite = proposerSuite(libres.map((g) => g.numero), premier, pieces.flatMap((p) => p.numero ?? []));
    return new Map(libres.map((g, i) => [g.key, suite[i]]));
  };
  const aGarder = [...idees(s.rangement).values()].flatMap((n) => n ?? []);
  const doubles = numerosEnDouble([...pieces.map((p) => ({ numero: p.numero, vendu: p.etape === "vendu" })), ...groups.map((g) => ({ numero: g.targetItemId ? null : (g.numero ?? null) }))]);

  // Des articles créés d'avance, sans photo : on propose, jamais on ne décide.
  const vises = new Set(groups.map((g) => g.targetItemId));
  const enAttente = pieces.filter((p) => p.etape === "finir" && !p.img && !vises.has(p.id)).sort((a, b) => a.n - b.n);
  const libres = groups.filter((g) => !g.targetItemId);

  const nouveaux = libres.length;
  const total = s.etape?.nom === "preparation" ? s.etape.total : s.photos.length - trash.length;
  // Des photos de décor, ou toutes floues : tout est dans les photos écartées.
  const rien = !groups.length && !s.etape;
  const bilan = `${plural(groups.length, "vêtement(s)")}, ${plural(ordre.length, "photo(s)")}`;
  const bouton = !nouveaux ? "Ajouter les photos" : nouveaux < groups.length ? "Tout enregistrer" : nouveaux > 1 ? `Enregistrer les ${nouveaux} articles` : "Enregistrer l’article";

  return (
    <>
      <header className="rv-tete">
        <div>
          <h1>{groups.length ? plural(groups.length, "vêtement(s)") : rien ? "Aucun vêtement" : plural(total, "photo(s)")}</h1>
          {rien ? <p>Vendia n’en a vu sur aucune photo. Si elle se trompe, touchez une photo pour la remettre.</p> : null}
          {groups.length ? (
            <p>
              {plural(ordre.length, "photo(s)")}<span className="max-md:hidden">, un cadre par vêtement</span>. Une photo mal placée{" "}?{" "}
              <span className="max-md:hidden">Glissez-la dans le bon cadre.</span>
              <span className="md:hidden">Cochez-la.</span>
            </p>
          ) : null}
        </div>
        <div className="rv-droite" inert={envoi !== null}>
          <Button className="md:hidden" onClick={prendre}>
            Prendre une photo
          </Button>
          <Button onClick={choisir}>Ajouter des photos</Button>
        </div>
      </header>

      <div className="rv-dedans rv-atelier" inert={envoi !== null}>
        <Mots s={s} />
        {groups.length && !s.etape ? (
          <div className="rv-rapides">
            {groups.length > 1 && ordre.length <= 12 ? <Button onClick={() => s.changer(toutReunir, "Un seul vêtement")}>C’est un seul vêtement</Button> : null}
            {numerote && aGarder.length ? (
              <Button
                onClick={() =>
                  s.changer(
                    (r) => [...idees(r)].reduce((x, [cle, n]) => (n ? numeroter(x, cle, n) : x), r),
                    aGarder.length > 1 ? `Numéros ${direSuite(aGarder)} gardés` : `Numéro ${aGarder[0]} gardé`,
                  )
                }
              >
                <span>
                  Garder <span className="max-md:hidden">{aGarder.length > 1 ? "les numéros proposés" : "le numéro proposé"}{" "}: </span>
                  {direSuite(aGarder)}
                </span>
              </Button>
            ) : null}
            <MalRange s={s} />
            {s.compare ? <p role="status" className="max-md:hidden">Vendia vérifie qu’aucun vêtement n’est coupé en deux.</p> : null}
          </div>
        ) : null}
        {enAttente.length && libres.length && !s.etape && !sansEux ? (
          <div className="rv-demande">
            <p>
              <b>
                {plural(enAttente.length, "article(s)")} {enAttente.length > 1 ? "attendent leurs" : "attend ses"} photos
              </b>{" "}
              ({enAttente.slice(0, 3).map((p) => (p.numero ? `N° ${p.numero}` : p.titre)).join(", ")}
              {enAttente.length > 3 ? "…" : ""}). Ce sont ces vêtements{" "}?
            </p>
            <div className="rv-gestes">
              <Button
                variant="primary"
                onClick={() => s.changer((r) => libres.slice(0, enAttente.length).reduce((x, g, i) => viser(x, g.key, enAttente[i].id), r), "Photos données aux articles, dans l’ordre")}
              >
                Oui, dans l’ordre
              </Button>
              <Button className="rv-b" onClick={() => setSansEux(true)}>
                Non
              </Button>
            </div>
          </div>
        ) : null}

        <div className="rv-casiers">
          {groups.map((g, i) => (
            <Vetement
              key={g.key}
              g={g}
              s={s}
              atelier={atelier}
              articles={articles}
              proposition={s.propositions.find(
                (p) => p.de === g.key && !g.targetItemId && ("key" in p.vers ? groups.some((x) => x.key === (p.vers as { key: string }).key && x.key !== g.key) : articles.has(p.vers.itemId)),
              )}
              numerote={numerote}
              double={!!g.numero && doubles.has(cleNumero(g.numero))}
              proposer={() => idees(s.actuel()).get(g.key) ?? null}
              premier={i === 0}
              seul={groups.length === 1}
              choisirSonVetement={() => setCoches(new Set(g.photoIds))}
            />
          ))}
          {s.etape ? <EnCours s={s} /> : null}
        </div>

        {trash.length ? (
          <section className="rv-ecartees">
            <h2>{plural(trash.length, "photo(s) écartée(s)")}</h2>
            <p>{trash.length > 1 ? "Elles ne seront pas enregistrées. Touchez-en une pour la remettre." : "Elle ne sera pas enregistrée. Touchez-la pour la remettre."}</p>
            <ul>
              {trash.map((id) => (
                <li key={id}>
                  <button type="button" onClick={() => s.changer((r) => restorePhoto(r, id, chronologie(s.photos).map((p) => p.id)), "Photo remise")} aria-label="Remettre cette photo">
                    {/* eslint-disable-next-line @next/next/no-img-element -- photo encore dans le navigateur */}
                    <img src={photos.get(id)?.url} alt="" />
                  </button>
                </li>
              ))}
            </ul>
          </section>
        ) : null}
        {children}
      </div>

      {/* Rien à enregistrer tant que Vendia range les premières photos : la barre attend aussi. */}
      <div className="rv-socle" hidden={!groups.length}>
        {enMain.length && !envoi ? (
          <BarreRanger
            nombre={enMain.length}
            glisse={glissee !== null}
            destinations={groups
              .filter((g) => !enMain.every((id) => g.photoIds.includes(id)))
              .map((g) => {
                const { numero, titre } = etiquette(g, articles);
                return { cle: g.key, nom: numero ? `N° ${numero}` : titre, detail: numero ? titre : null, url: photos.get(g.photoIds[0])?.url };
              })}
            atelier={atelier}
            mettre={(vers) => ranger(enMain, { vers })}
            fermer={() => setCoches(AUCUNE)}
          />
        ) : (
          <BarreGarder bilan={bilan} bouton={bouton} envoi={envoi} erreur={erreur} bloque={s.etape !== null} garder={enregistrer} />
        )}
      </div>
      {grande && photos.has(grande) ? <EnGrand id={grande} s={s} ordre={ordre} titre={(g) => direArticle(etiquette(g, articles))} aller={setGrande} cocher={(id) => setCoches(new Set([id]))} /> : null}
    </>
  );
}

/** Ce qui s'est mal passé ou mérite un mot, au-dessus des vêtements. */
function Mots({ s }: { s: Seance }) {
  return (
    <>
      {s.panne ? (
        <div role="alert" className="rv-demande">
          <p>
            <b>{s.panne}</b> Vos photos sont là quand même{" "}: vérifiez les cadres, ou réessayez.
          </p>
          <Button variant="primary" onClick={() => s.recommencer()}>
            Réessayer
          </Button>
        </div>
      ) : null}
      {[s.refus, s.laissees, s.gardee ? null : "Ce navigateur ne peut pas garder la séance si vous fermez la page. Enregistrez avant de partir."].map((mot) =>
        mot ? (
          <p key={mot} role="status" className="rv-mot">
            {mot}
          </p>
        ) : null,
      )}
    </>
  );
}

/** Les photos pas encore rangées, et où en est Vendia. */
function EnCours({ s }: { s: Seance }) {
  const { nom, fait, total } = s.etape!;
  return (
    <section className="rv-casier" aria-label="Photos en cours de rangement" aria-busy="true">
      <div className="rv-entete">
        {nom === "preparation" ? (
          <>
            <p>
              {plural(fait, "photo(s)")} sur {total} prête{fait > 1 ? "s" : ""}.
            </p>
            <Avance part={total ? fait / total : 0} />
          </>
        ) : (
          <>
            <Recherche key={fait} fait={fait} total={total} />
            <button type="button" className="rv-lien" onClick={s.sansAttendre}>
              Les ranger moi-même
            </button>
          </>
        )}
      </div>
      <ul className="rv-planche">
        {aRanger(s.photos, s.rangement).map((p) => (
          <li key={p.id} className="rv-cliche">
            {/* eslint-disable-next-line @next/next/no-img-element -- photo encore dans le navigateur */}
            <img src={p.url} alt="" />
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Le rangement ne va pas du tout : dire combien il y a de vêtements, ou tout reprendre. */
function MalRange({ s }: { s: Seance }) {
  const [nombre, setNombre] = useState("");
  const attendus = Number.parseInt(nombre, 10) || undefined;
  return (
    <details className="rv-mal">
      <summary className="rv-lien">Mal rangé{" "}?</summary>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          s.recommencer(attendus);
        }}
      >
        <label>
          Combien de vêtements y a-t-il{" "}?
          <input inputMode="numeric" value={nombre} onChange={(e) => setNombre(e.target.value.replace(/\D/g, "").slice(0, 3))} placeholder="Par exemple 3" autoComplete="off" />
        </label>
        <Button variant="primary">Ranger de nouveau</Button>
        <button type="button" className="rv-lien" onClick={() => s.parHeure(attendus)}>
          Ranger par heure de prise de vue
        </button>
        <button type="button" className="rv-lien" onClick={s.vider}>
          Retirer toutes les photos
        </button>
      </form>
    </details>
  );
}

/** La photo en grand, et ses gestes. */
function EnGrand({
  id,
  s,
  ordre,
  titre,
  aller,
  cocher,
}: {
  id: string;
  s: Seance;
  ordre: string[];
  titre: (g: EditableGroup) => string;
  aller: (id: string | null) => void;
  cocher: (id: string) => void;
}) {
  const { groups } = s.rangement;
  const g = groups.find((x) => x.photoIds.includes(id));
  if (!g) return null;
  const rang = g.photoIds.indexOf(id);
  const partir = (fn: (r: GroupingState) => GroupingState, mot: string) => () => {
    aller(null);
    s.changer(fn, mot);
  };
  const gestes: Geste[] = [{ nom: "Tourner d’un quart de tour", trait: "tourner", faire: () => void s.tourner(id, 90) }];
  if (rang > 0) gestes.unshift({ nom: "En faire la photo principale", trait: "etoile", faire: () => s.changer((r) => setMain(r, id)) });
  if (groups.length > 1) {
    gestes.push({
      nom: "Mettre avec un autre vêtement",
      trait: "deplacer",
      faire: () => {
        aller(null);
        cocher(id);
      },
    });
  }
  if (g.photoIds.length > 1) gestes.push({ nom: "Nouveau vêtement avec cette photo", trait: "plus", faire: partir((r) => newGroupFrom(r, [id]), "Nouveau vêtement") });
  if (rang > 0 && rang < g.photoIds.length - 1) gestes.push({ nom: "Nouveau vêtement avec celle-ci et les suivantes", trait: "couper", faire: partir((r) => splitAt(r, id), "Vêtement séparé en deux") });
  gestes.push({ nom: "Écarter cette photo", trait: "corbeille", faire: partir((r) => trashMany(r, [id]), "Photo écartée") });

  const ici = ordre.indexOf(id);
  return (
    <Visionneuse
      photo={s.photos.find((p) => p.id === id)!}
      titre={titre(g)}
      rang={rang + 1}
      total={g.photoIds.length}
      vue={g.views?.[id]}
      gestes={gestes}
      voisine={(pas) => (ordre[ici + pas] ? () => aller(ordre[ici + pas]) : null)}
      fermer={() => aller(null)}
    />
  );
}
