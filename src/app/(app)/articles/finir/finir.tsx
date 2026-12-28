"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChampPrix } from "@/components/revers/champ-prix";
import { Metre } from "@/components/revers/metre";
import { Vetement } from "@/components/revers/vetement";
import { Trait } from "@/components/ui/icons";
import { cn } from "@/components/ui/cn";
import { dire } from "@/components/ui/toast";
import { normaliserNumero } from "@/lib/domain/numero";
import { formatEuroShort } from "@/lib/domain/pricing";
import { CONDITION_LABELS, type ItemCondition } from "@/lib/domain/status";
import { formatCentsShort, parseEurosToCents } from "@/lib/money";
import { teinte } from "@/lib/revers/champs";
import { direManque } from "@/lib/revers/etapes";
import type { Piece } from "@/lib/revers/piece";
import { prixHabituel, resteAilleurs, taillesProposees, type Question } from "@/lib/revers/questions";
import { saisir } from "../saisie-actions";

/**
 * Compléter UN article, une question à la fois, puis retour à sa fiche.
 * Les autres articles ne s'enchaînent pas, et rien n'est mis en vente.
 */
export function Finir({ piece, tous, questions: aPoser, idee }: { piece: Piece; tous: Piece[]; questions: Question[]; idee: string | null }) {
  const router = useRouter();
  const [p, setP] = useState(piece);
  // Décidées à l'arrivée : la page qui se relit pendant qu'on répond ne change pas la suite.
  const [questions] = useState(aPoser);
  const [rang, setRang] = useState(0);
  const enAttente = useRef<Promise<boolean>[]>([]);
  const parti = useRef(false);
  const fiche = `/articles/${encodeURIComponent(piece.code)}`;
  const q = questions[rang];

  const suite = (n: number, manque: string[]) => {
    if (n < questions.length) return setRang(n);
    if (parti.current) return;
    parti.current = true;
    void Promise.all(enAttente.current).then((ok) => {
      if (ok.length && ok.every(Boolean))
        dire(
          manque.length
            ? `Enregistré. Il reste ${direManque(manque)}, quand vous voulez.`
            : "Enregistré. Cet article est prêt, publiez-le quand vous voulez.",
        );
      router.push(fiche);
      router.refresh();
    });
  };

  const repondre = (valeur: string) => {
    const cle = q === "etat" ? "état" : q;
    const manque = p.manque.filter((m) => m !== cle);
    const reponse = q === "numero" ? { numero: normaliserNumero(valeur) } : q === "taille" ? { taille: valeur } : q === "etat" ? { condition: valeur as ItemCondition } : { prix: parseEurosToCents(valeur) };
    setP({ ...p, ...reponse, manque });
    // On n'attend pas la base pour montrer la question suivante ; si elle refuse, on revient à celle-ci.
    const ici = rang;
    enAttente.current.push(
      saisir(p.id, q, valeur)
        .catch(() => ({ error: "Connexion perdue : ce n’est pas enregistré." }) as Awaited<ReturnType<typeof saisir>>)
        .then((r) => {
          if (r.error) dire(r.error);
          if (r.error && !parti.current) setRang(ici);
          return !r.error;
        }),
    );
    suite(rang + 1, manque);
  };

  return (
    <div className="rv-poser" style={teinte(p.champ)} data-champ={p.champ}>
      <div className="rv-bas">
        <Link className="rv-fermer" href={fiche}>
          <Trait name="fermer" size={18} />
          Fermer
        </Link>
        <div className="rv-fin">
          {rang > 0 ? (
            <button type="button" className="rv-lien" onClick={() => setRang(rang - 1)}>
              Revenir
            </button>
          ) : null}
          <button type="button" className="rv-lien" onClick={() => suite(rang + 1, p.manque)}>
            {q === "numero" ? "Sans numéro" : "Plus tard"}
          </button>
        </div>
      </div>
      <div className="rv-g">
        <Vetement piece={p} />
        <p className="rv-qui">
          <Link href={fiche}>{p.titre}</Link>
          <small>{[p.numero && `N° ${p.numero}`, p.condition ? CONDITION_LABELS[p.condition] : null, p.taille].filter(Boolean).join(", ")}</small>
        </p>
      </div>
      <div className="rv-q" key={q}>
        {questions.length > 1 ? (
          <p className="rv-rang">
            Question {rang + 1} sur {questions.length}
          </p>
        ) : null}
        {q === "taille" ? <Taille p={p} ok={repondre} /> : null}
        {q === "etat" ? <EtatDe p={p} ok={repondre} /> : null}
        {q === "prix" ? <PrixDe p={p} tous={tous} ok={repondre} /> : null}
        {q === "numero" ? <NumeroDe p={p} idee={idee} ok={repondre} /> : null}
        {resteAilleurs(p).length ? (
          <p className="rv-aide">
            Il manque aussi {direManque(resteAilleurs(p))} : ça se règle sur <Link href={resteAilleurs(p).every((m) => m.startsWith("photos")) ? fiche : `${fiche}/modifier`}>sa fiche</Link>, quand vous voulez.
          </p>
        ) : null}
      </div>
    </div>
  );
}

type Reponse = { p: Piece; ok: (valeur: string) => void };

/** Écrire une réponse qui n'est pas dans les boutons. */
function Autre({ nom, p, ok }: Reponse & { nom: string }) {
  const [v, setV] = useState("");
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
  const depart = p.prix ?? habituel?.cents ?? 15_00;
  const [v, setV] = useState<number | null>(depart);
  const max = Math.max(40, Math.ceil(((p.prix ?? habituel?.cents ?? 0) / 100) * 2 / 10) * 10);
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (v) ok(formatCentsShort(v));
      }}
    >
      <h1>Quel prix ?</h1>
      <p className="rv-aide">
        {habituel ? `${habituel.nombre > 1 ? `Vos ${habituel.nombre} articles du même genre sont` : "Votre article du même genre est"} à ${formatEuroShort(habituel.cents)}${habituel.nombre > 1 ? " en moyenne" : ""}. ` : ""}
        Glissez le ruban, ou tapez le prix. Rien n’est mis en vente.
      </p>
      <Metre valeur={v ?? depart} max={max} onChange={setV} autoFocus>
        <output className="rv-num">
          <ChampPrix aria-label="Prix, à taper" cents={v} onCents={setV} />
        </output>
      </Metre>
      <div className="rv-saisir">
        <button className={cn("rv-btn rv-revers", p.champ === "klein" && "rv-b")} disabled={v == null}>
          Garder ce prix
        </button>
      </div>
    </form>
  );
}

/** Le numéro écrit sur le vêtement : Vendia propose, on corrige si le papier dit autre chose. */
function NumeroDe({ p, idee, ok }: Reponse & { idee: string | null }) {
  const [v, setV] = useState(p.numero ?? idee ?? "");
  const champ = useRef<HTMLInputElement>(null);
  useEffect(() => champ.current?.select(), []);
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (normaliserNumero(v)) ok(v);
      }}
    >
      <h1>Quel numéro ?</h1>
      <p className="rv-aide">Celui que vous avez écrit dessus.{idee ? " Vendia propose le suivant, corrigez-le si besoin." : ""}</p>
      <div className="rv-saisir rv-grand-numero">
        <input ref={champ} className="rv-nu rv-num" value={v} onChange={(e) => setV(e.target.value)} placeholder="1.1" aria-label="Numéro de l’article" autoComplete="off" autoFocus maxLength={24} enterKeyHint="done" />
        <button className={cn("rv-btn rv-revers", p.champ === "klein" && "rv-b")} disabled={!normaliserNumero(v)}>
          Garder ce numéro
        </button>
      </div>
    </form>
  );
}
