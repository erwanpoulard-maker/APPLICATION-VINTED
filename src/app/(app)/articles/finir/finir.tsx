"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Metre } from "@/components/revers/metre";
import { Vetement } from "@/components/revers/vetement";
import { cn } from "@/components/ui/cn";
import { dire } from "@/components/ui/toast";
import { formatEuroShort } from "@/lib/domain/pricing";
import { CONDITION_LABELS, type ItemCondition } from "@/lib/domain/status";
import { formatCentsShort, parseEurosToCents } from "@/lib/money";
import { CHAMPS, teinte } from "@/lib/revers/champs";
import { direManque } from "@/lib/revers/etapes";
import type { Piece } from "@/lib/revers/piece";
import { nomBac } from "@/lib/revers/piece";
import { murDeBacs, prixHabituel, questionsDe, resteAilleurs, taillesProposees, type Question } from "@/lib/revers/questions";
import { calme } from "@/lib/ui/mouvement";
import { saisir } from "../saisie-actions";

type Etape = { code: string; q: Question | "ailleurs" };

/** Finir les articles, une seule question à la fois, sans jamais ouvrir de formulaire. */
export function Finir({ pieces: depart, debut }: { pieces: Piece[]; debut: string | null }) {
  const router = useRouter();
  const [pieces, setPieces] = useState(depart);
  // La file est décidée à l'arrivée : l'ordre ne bouge plus pendant qu'on répond.
  const [file, setFile] = useState(() => {
    const l = depart.filter((p) => p.etape === "finir" || (p.code === debut && p.etape === "pret" && !p.bac)).map((p) => p.code);
    return debut && l.includes(debut) ? [debut, ...l.filter((c) => c !== debut)] : l;
  });
  const [sautees, setSautees] = useState<Set<string>>(new Set());
  const [pile, setPile] = useState<Etape[]>([]);
  const [retour, setRetour] = useState<Etape | null>(null);
  const vetement = useRef<HTMLDivElement>(null);
  const occupe = useRef(false);

  const par = useMemo(() => new Map(pieces.map((p) => [p.code, p])), [pieces]);
  const etapeSuivante = useCallback(
    (code: string): Etape | null => {
      const p = par.get(code);
      if (!p) return null;
      const q = questionsDe(p).find((x) => !sautees.has(`${code}/${x}`));
      if (q) return { code, q };
      return resteAilleurs(p).length && !sautees.has(`${code}/ailleurs`) ? { code, q: "ailleurs" } : null;
    },
    [par, sautees],
  );
  const etape = retour ?? file.map(etapeSuivante).find((e) => e) ?? null;
  const p = etape ? par.get(etape.code)! : null;
  const fini = !etape;
  useEffect(() => {
    if (fini) router.refresh();
  }, [fini, router]);

  /** Le vêtement s'envole quand sa dernière question est répondue. */
  const envol = async (code: string, apres: Piece) => {
    const reste = questionsDe(apres).some((x) => !sautees.has(`${code}/${x}`)) || resteAilleurs(apres).length;
    const el = vetement.current?.querySelector("img");
    if (reste || !el || calme()) return;
    await el
      .animate([{ transform: "none" }, { transform: "scale(1.08) rotate(-4deg)", offset: 0.4 }, { transform: "translateY(-130%) rotate(7deg)" }], {
        duration: 380,
        easing: "cubic-bezier(.6,0,.7,.2)",
        fill: "forwards",
      })
      .finished.catch(() => {});
  };

  const repondre = async (valeur: string) => {
    if (!etape || !p || etape.q === "ailleurs" || occupe.current) return;
    occupe.current = true;
    const { q } = etape;
    const cle = q === "etat" ? "état" : q;
    const nouvelle: Piece = {
      ...p,
      manque: p.manque.filter((m) => m !== cle),
      ...(q === "taille" ? { taille: valeur } : q === "bac" ? { bac: valeur } : q === "etat" ? { condition: valeur as ItemCondition } : { prix: parseEurosToCents(valeur) }),
    };
    // On n'attend pas la base pour passer à la suite ; si elle refuse, on revient à la question.
    const envoi = saisir(p.id, q, valeur);
    if (!retour) await envol(p.code, nouvelle);
    setPieces((l) => l.map((x) => (x.code === p.code ? nouvelle : x)));
    setPile((l) => [...l, etape]);
    setRetour(null);
    occupe.current = false;
    const r = await envoi.catch(() => ({ error: "Connexion perdue : ce n’est pas enregistré." }) as Awaited<ReturnType<typeof saisir>>);
    if (r.error) {
      dire(r.error);
      setPieces((l) => l.map((x) => (x.code === p.code ? { ...x, manque: q === "bac" ? x.manque : [...x.manque, cle], ...(q === "bac" ? { bac: null } : {}) } : x)));
      setRetour({ code: p.code, q });
    } else if (r.texte && (q === "taille" || q === "bac")) setPieces((l) => l.map((x) => (x.code === p.code ? { ...x, [q]: r.texte } : x)));
  };

  const plusTard = () => {
    if (!etape) return;
    setRetour(null);
    // Le bac se passe tout seul ; le reste renvoie l'article à la fin de la file, une fois.
    if (etape.q === "bac") return setSautees((s) => new Set(s).add(`${etape.code}/bac`));
    setSautees((s) => {
      const n = new Set(s);
      for (const q of ["taille", "etat", "prix", "bac", "ailleurs"]) n.add(`${etape.code}/${q}`);
      return n;
    });
    setFile((l) => [...l.filter((c) => c !== etape.code), etape.code]);
  };
  const revenir = () => {
    const l = [...pile];
    const e = l.pop();
    setPile(l);
    if (e) setRetour(e);
  };

  if (!etape || !p) return <Fini pieces={pieces} faits={pile.length} restent={file.filter((c) => par.get(c)!.manque.length).length} />;

  const faits = file.filter((c) => !par.get(c)!.manque.length).length;
  return (
    <div className="rv-suite-couleur">
      <div key={p.code} className="rv-poser" style={teinte(p.champ)} data-champ={p.champ}>
        <div className="rv-bas">
          <div className="rv-file" role="img" aria-label={`${faits} sur ${file.length} finis`}>
            {file.slice(0, 24).map((c) => {
              const x = par.get(c)!;
              const fond = CHAMPS[x.champ].fond;
              return <i key={c} className={cn("rv-revers", c === p.code && "rv-la", !x.manque.length && "rv-ok")} style={{ "--c1": x.champ === p.champ ? "#fff" : fond } as React.CSSProperties} />;
            })}
          </div>
          <div className="rv-fin">
            {pile.length ? (
              <button type="button" className="rv-lien" onClick={revenir}>
                Revenir
              </button>
            ) : null}
            <button type="button" className="rv-lien" onClick={plusTard}>
              {etape.q === "bac" ? "Pas de bac" : "Plus tard"}
            </button>
          </div>
        </div>
        <div className="rv-g" ref={vetement}>
          <Vetement piece={p} />
          <p className="rv-qui">
            <Link href={`/articles/${encodeURIComponent(p.code)}`}>{p.titre}</Link>
            <small>{[p.code, p.condition ? CONDITION_LABELS[p.condition] : null, p.taille].filter(Boolean).join(", ")}</small>
          </p>
        </div>
        <div className="rv-q" key={`${p.code}/${etape.q}`}>
          {etape.q === "taille" ? <Taille p={p} ok={repondre} /> : null}
          {etape.q === "etat" ? <EtatDe p={p} ok={repondre} /> : null}
          {etape.q === "prix" ? <PrixDe p={p} tous={pieces} ok={repondre} /> : null}
          {etape.q === "bac" ? <Bac p={p} tous={pieces} ok={repondre} /> : null}
          {etape.q === "ailleurs" ? (
            <>
              <h1>Il manque {direManque(resteAilleurs(p))}</h1>
              <p className="rv-aide">Ça se règle sur la fiche. Vous revenez ici juste après.</p>
              <div className="rv-saisir">
                <Link className={cn("rv-btn rv-revers", p.champ === "klein" && "rv-b")} href={`/articles/${encodeURIComponent(p.code)}${resteAilleurs(p).every((m) => m.startsWith("photos")) ? "" : "/modifier"}`}>
                  Ouvrir la fiche
                </Link>
              </div>
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
}

type Reponse = { p: Piece; ok: (valeur: string) => void };

/** Écrire une réponse qui n'est pas dans les boutons. */
function Autre({ nom, p, ok, initial = "" }: Reponse & { nom: string; initial?: string }) {
  const [v, setV] = useState(initial);
  return (
    <form
      className="rv-saisir"
      onSubmit={(e) => {
        e.preventDefault();
        if (v.trim()) ok(v.trim());
      }}
    >
      <input className="rv-nu" value={v} onChange={(e) => setV(e.target.value)} placeholder={nom} aria-label={nom} autoComplete="off" />
      {v.trim() ? <button className={cn("rv-btn rv-revers", p.champ === "klein" && "rv-b")}>Valider</button> : null}
    </form>
  );
}

function Taille({ p, ok }: Reponse) {
  const l = taillesProposees(p.categorieKey);
  return (
    <>
      <h1>Quelle taille ?</h1>
      <p className="rv-aide">{l.length ? "Regardez l’étiquette. Elle n’est pas dans la liste ? Tapez-la." : "Tapez ce qui est écrit sur l’étiquette."}</p>
      {l.length ? (
        <div className="rv-choix" data-n={l.length > 15 ? "beaucoup" : undefined}>
          {l.map((t) => {
            const [grand, ...reste] = t.split(/\s+[-/]\s+/);
            return (
              <button key={t} type="button" aria-pressed={t === p.taille} onClick={() => ok(t)}>
                {grand}
                {reste.length ? <small>{reste.join(" / ").replace(/^(\d+)FR$/, "$1 FR")}</small> : null}
              </button>
            );
          })}
        </div>
      ) : null}
      <Autre nom="Autre taille" p={p} ok={ok} />
    </>
  );
}

function EtatDe({ p, ok }: Reponse) {
  return (
    <>
      <h1>Quel état ?</h1>
      <p className="rv-aide">Les mots exacts de Vinted.</p>
      <div className="rv-choix rv-deux">
        {(Object.keys(CONDITION_LABELS) as ItemCondition[]).map((c) => (
          <button key={c} type="button" aria-pressed={c === p.condition} onClick={() => ok(c)}>
            {CONDITION_LABELS[c]}
          </button>
        ))}
      </div>
    </>
  );
}

function PrixDe({ p, tous, ok }: Reponse & { tous: Piece[] }) {
  const habituel = useMemo(() => prixHabituel(p, tous), [p, tous]);
  const [v, setV] = useState(p.prix ?? habituel?.cents ?? 15_00);
  const [ecrit, setEcrit] = useState<string | null>(null);
  const max = Math.max(40, Math.ceil(((p.prix ?? habituel?.cents ?? 0) / 100) * 2 / 10) * 10);
  const envoyer = () => {
    const c = ecrit != null ? parseEurosToCents(ecrit.replace("€", "")) : v;
    if (c && c > 0) ok(formatCentsShort(c));
  };
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        envoyer();
      }}
    >
      <h1>Quel prix ?</h1>
      <p className="rv-aide">
        {habituel ? `${habituel.nombre > 1 ? `Vos ${habituel.nombre} articles du même genre sont` : "Votre article du même genre est"} à ${formatEuroShort(habituel.cents)}${habituel.nombre > 1 ? " en moyenne" : ""}. ` : ""}
        Glissez le ruban, ou tapez le prix.
      </p>
      <Metre valeur={v} max={max} onChange={(c) => { setEcrit(null); setV(c); }} autoFocus>
        <output className="rv-num">
          <input
            className="rv-nu"
            inputMode="decimal"
            aria-label="Prix, à taper"
            value={ecrit ?? formatEuroShort(v)}
            onFocus={(e) => {
              setEcrit(formatCentsShort(v));
              const el = e.currentTarget;
              requestAnimationFrame(() => el.select());
            }}
            onChange={(e) => {
              setEcrit(e.target.value);
              const c = parseEurosToCents(e.target.value.replace("€", ""));
              if (c && c > 0) setV(c);
            }}
            onBlur={() => setEcrit(null)}
          />
        </output>
      </Metre>
      <div className="rv-saisir">
        <button className={cn("rv-btn rv-revers", p.champ === "klein" && "rv-b")}>Garder ce prix</button>
      </div>
    </form>
  );
}

function Bac({ p, tous, ok }: Reponse & { tous: Piece[] }) {
  const { cases, libre, autres } = useMemo(() => murDeBacs(tous.filter((x) => x.id !== p.id)), [tous, p.id]);
  useEffect(() => {
    if (!libre) return;
    const k = (e: KeyboardEvent) => {
      if (e.key !== "Enter" || document.querySelector("dialog[open]") || (e.target as Element).closest("button,a,input")) return;
      ok(libre);
    };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [libre, ok]);
  return (
    <>
      <h1>Quel bac ?</h1>
      <p className="rv-aide">
        {libre ? (
          <>
            Le premier libre est {libre}.<span className="max-md:hidden"> Entrée pour le prendre.</span>
          </>
        ) : (
          "Où l’avez-vous rangé ?"
        )}
      </p>
      {cases.length ? (
        <div className="rv-choix rv-bacs">
          {cases.map((c) => (
            <button
              key={c.nom}
              type="button"
              className={cn(c.nom === libre && "rv-libre", c.occupants.length > 0 && "rv-pris")}
              title={c.occupants.length ? `Déjà dedans : ${c.occupants.map((x) => x.titre).join(", ")}` : undefined}
              onClick={() => ok(c.nom)}
            >
              {c.nom}
              {c.occupants.length > 1 ? <small>{c.occupants.length}</small> : null}
              {c.occupants[0]?.mini ? (
                // eslint-disable-next-line @next/next/no-img-element -- lien signé temporaire vers le stockage privé
                <img src={c.occupants[0].mini} alt="" />
              ) : null}
            </button>
          ))}
        </div>
      ) : autres.length ? (
        <div className="rv-choix rv-deux">
          {autres.map((a) => (
            <button key={a} type="button" onClick={() => ok(a)}>
              {a}
            </button>
          ))}
        </div>
      ) : null}
      <Autre nom="Autre endroit" p={p} ok={ok} initial={p.bac ? (nomBac(p.bac) ?? "") : ""} />
    </>
  );
}

function Fini({ pieces, faits, restent }: { pieces: Piece[]; faits: number; restent: number }) {
  // Pendant la série, `manque` est tenu à jour ici : pas besoin d'attendre la base.
  const prets = pieces.filter((p) => p.etape === "pret" || (p.etape === "finir" && !p.manque.length));
  return (
    <div className="rv-fini rv-pile">
      {prets
        .filter((p) => p.img)
        .slice(0, 6)
        .map((p, k) => (
          // eslint-disable-next-line @next/next/no-img-element -- lien signé temporaire vers le stockage privé
          <img key={p.id} src={p.img!} alt="" className={cn(p.aDetourer && "rv-entiere")} style={{ "--k": k, "--a": k % 3, "--b": k >> 1, rotate: `${((k * 47) % 30) - 15}deg` } as React.CSSProperties} />
        ))}
      <h1>{prets.length ? `${prets.length} ${prets.length > 1 ? "prêts" : "prêt"}` : "Rien à finir"}</h1>
      <p>
        {restent
          ? `${restent > 1 ? `${restent} articles attendent` : "Un article attend"} encore une réponse. Les autres peuvent partir dans vos brouillons Vinted.`
          : prets.length
            ? `${faits ? "Plus rien à remplir." : "Tout est déjà rempli."} Il reste à les envoyer dans vos brouillons Vinted.`
            : "Importez une séance photo, et vos articles arriveront ici."}
      </p>
      <div className="rv-btns">
        {prets.length ? (
          <Link className="rv-btn rv-b rv-revers" href="/publication">
            Préparer les brouillons
          </Link>
        ) : (
          <Link className="rv-btn rv-b rv-revers" href="/importer">
            Importer des photos
          </Link>
        )}
        <Link className="rv-lien" href="/articles">
          Voir les articles
        </Link>
      </div>
    </div>
  );
}
