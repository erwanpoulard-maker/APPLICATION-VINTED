"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CaseNumero, caseVoisine } from "@/components/revers/numero";
import { Vendu } from "@/components/revers/vendu";
import { cn } from "@/components/ui/cn";
import { Trait } from "@/components/ui/icons";
import { dire } from "@/components/ui/toast";
import { cleNumero, comparerNumeros, numerosEnDouble, proposerNumero } from "@/lib/domain/numero";
import { STATUS_STYLES } from "@/lib/domain/status";
import { formatCents } from "@/lib/money";
import { teinte } from "@/lib/revers/champs";
import { direManque, ETAPES } from "@/lib/revers/etapes";
import { direJour, parJour } from "@/lib/revers/jours";
import type { Piece } from "@/lib/revers/piece";
import { resteAilleurs } from "@/lib/revers/questions";
import { plural } from "@/lib/text/plural";
import { saisir } from "./saisie-actions";
import { moveItem } from "./status-actions";
import { useSupprimer } from "./supprimer";

export type Tri = "jour" | "numero";

export const etiquette = (p: Piece) => (p.etape === "vente" && p.statut !== "publie" ? STATUS_STYLES[p.statut].label : p.statut === "expedie" ? "Expédié" : ETAPES.find((e) => e.cle === p.etape)!.un);
export const euros = (c: number | null) => (c == null ? "" : formatCents(c, { round: true }));
const COUPE = { error: "Connexion perdue : ce n’est pas enregistré." };

/** Relit la page quand la saisie s'est calmée : quinze numéros d'affilée ne la rechargent pas quinze fois. */
function useRelire(relire?: () => void) {
  const router = useRouter();
  const attente = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(attente.current), []);
  return () => {
    clearTimeout(attente.current);
    attente.current = setTimeout(relire ?? (() => router.refresh()), 700);
  };
}

type Tape = { valeur: string | null; avant: string | null };

/** Les numéros affichés : ceux de la base, et ceux qu'on vient de taper avant qu'elle ne réponde. */
function useNumeros(toutes: readonly Piece[], apres: () => void) {
  const [tapes, setTapes] = useState<ReadonlyMap<string, Tape>>(new Map());
  // La case suivante propose son numéro avant le prochain affichage : elle lit ici le dernier tapé.
  const frais = useRef(tapes);
  const numeroDe = (p: Piece, m: ReadonlyMap<string, Tape>) => {
    const t = m.get(p.id);
    return t && t.avant === p.numero ? t.valeur : p.numero;
  };
  const poser = (p: Piece, valeur: string | null) => {
    frais.current = new Map(frais.current).set(p.id, { valeur, avant: p.numero });
    setTapes(frais.current);
  };
  const garder = async (p: Piece, valeur: string | null) => {
    const precedent = numeroDe(p, frais.current);
    poser(p, valeur);
    const r = await saisir(p.id, "numero", valeur ?? "").catch(() => COUPE);
    if (r.error) {
      poser(p, precedent);
      return dire(r.error);
    }
    dire(valeur ? `N° ${valeur} noté` : "Numéro effacé", () => void garder(p, precedent));
    apres();
  };
  const actuels = useMemo(() => new Map(toutes.map((p) => [p.id, numeroDe(p, tapes)])), [toutes, tapes]);
  const doubles = useMemo(() => numerosEnDouble(toutes.map((p) => ({ numero: actuels.get(p.id) ?? null, vendu: p.etape === "vendu" }))), [toutes, actuels]);
  return {
    actuels,
    doubles,
    garder,
    proposer: (p: Piece) => proposerNumero(toutes.map((x) => ({ id: x.id, n: x.n, numero: numeroDe(x, frais.current) })), p.id),
  };
}

/**
 * Tous les articles en lignes. On tape directement le numéro, la taille ou le prix :
 * c'est enregistré tout de suite, et rien n'oblige à remplir le reste.
 */
export function Tableau({
  pieces,
  toutes = pieces,
  aujourdhui,
  tri = "jour",
  relire,
}: {
  pieces: Piece[];
  /** Tous les articles de la boutique : pour proposer le bon numéro et repérer les doubles. */
  toutes?: Piece[];
  aujourdhui: string;
  tri?: Tri;
  /** Par défaut, la page se relit après une saisie. */
  relire?: () => void;
}) {
  const apres = useRelire(relire);
  const numeros = useNumeros(toutes, apres);
  const { supprimer, enCours } = useSupprimer();
  const [vend, setVend] = useState<Piece | null>(null);
  const groupes = useMemo(() => {
    if (tri === "jour") return parJour(pieces);
    const n = (p: Piece) => p.numero ?? "";
    // Les articles sans numéro restent à la fin, les plus récents d'abord.
    return [{ jour: null, pieces: [...pieces].sort((a, b) => (n(a) && n(b) ? comparerNumeros(n(a), n(b)) : n(a) ? -1 : n(b) ? 1 : b.n - a.n)) }];
  }, [pieces, tri]);

  return (
    <div className="rv-liste rv-saisie-directe">
      <table>
        <thead>
          <tr>
            <th aria-label="Photo" />
            <th>N°</th>
            <th>Article</th>
            <th>Taille</th>
            <th>Prix</th>
            <th>Étape</th>
            <th aria-label="Supprimer" />
          </tr>
        </thead>
        {groupes.map((g) => (
          <tbody key={g.jour ?? "tous"}>
            {g.jour ? (
              <tr className="rv-jour">
                <th colSpan={7} scope="rowgroup">
                  {direJour(g.jour, aujourdhui)} <span>{plural(g.pieces.length, "article(s)")}</span>
                </th>
              </tr>
            ) : null}
            {g.pieces.map((p) => {
              const numero = numeros.actuels.get(p.id) ?? null;
              return (
                <Ligne key={p.id} p={p} onVendu={setVend} onSupprimer={enCours ? undefined : () => supprimer([{ id: p.id, enVente: p.etape === "vente" }], relire)} apres={apres}>
                  <CaseNumero
                    valeur={numero}
                    nom={p.titre}
                    double={!!numero && p.etape !== "vendu" && numeros.doubles.has(cleNumero(numero))}
                    proposer={() => numeros.proposer(p)}
                    garder={(n) => void numeros.garder(p, n)}
                  />
                </Ligne>
              );
            })}
          </tbody>
        ))}
      </table>
      {vend ? <Vendu article={vend} onClose={() => setVend(null)} /> : null}
    </div>
  );
}

function Ligne({ p, children, onVendu, onSupprimer, apres }: { p: Piece; children: React.ReactNode; onVendu: (p: Piece) => void; onSupprimer?: () => void; apres: () => void }) {
  const router = useRouter();
  const fiche = `/articles/${encodeURIComponent(p.code)}`;
  const ailleurs = p.etape === "finir" ? resteAilleurs(p) : [];
  const expedier = async () => {
    const r = await moveItem(p.id, "expedie").catch(() => COUPE);
    if (r.error) return dire(r.error);
    dire("Noté : expédié.", () => void moveItem(p.id, "vendu").then(apres));
    apres();
  };
  return (
    <tr
      onDoubleClick={(e) => {
        if (!(e.target as Element).closest("input,a,button")) router.push(`${fiche}/modifier?retour=/articles`);
      }}
    >
      <td className="rv-v">
        <Link href={fiche} style={teinte(p.champ)} tabIndex={-1} aria-hidden="true">
          {p.mini ? (
            // eslint-disable-next-line @next/next/no-img-element -- lien signé temporaire vers le stockage privé
            <img src={p.mini} alt="" loading="lazy" className={cn(p.aDetourer && "rv-pleinphoto")} />
          ) : null}
        </Link>
      </td>
      <td className="rv-no">{children}</td>
      <td className="rv-ti">
        <Link href={fiche}>{p.titre}</Link>
        <small>
          {p.marque}
          <span className="rv-etape-tel">{p.marque ? `, ${etiquette(p).toLowerCase()}` : etiquette(p)}</span>
        </small>
        {ailleurs.length ? (
          <small>
            <Link href={`${fiche}${ailleurs.every((m) => m.startsWith("photos")) ? "" : "/modifier"}`}>Manque {direManque(ailleurs)}</Link>
          </small>
        ) : null}
      </td>
      <Case p={p} champ="taille" valeur={p.taille ?? ""} nom="Taille" classe="rv-tl" apres={apres} />
      <Case p={p} champ="prix" valeur={euros(p.prix)} nom="Prix" classe="rv-pr" apres={apres} />
      <td className="rv-st" style={teinte(p.champ)}>
        <span>
          <i className={p.etape === "finir" ? "" : "rv-coin"} data-st={p.etape} aria-hidden="true" />
          {p.statut === "vendu" ? "À expédier" : etiquette(p)}
        </span>
        {p.etape === "vente" ? (
          <button type="button" className="rv-petit" onClick={() => onVendu(p)}>
            C’est vendu
          </button>
        ) : p.statut === "vendu" ? (
          <button type="button" className="rv-petit" onClick={() => void expedier()}>
            Colis déposé
          </button>
        ) : null}
      </td>
      <td className="rv-jeter">
        {p.etape === "vendu" ? null : (
          <button type="button" onClick={onSupprimer} disabled={!onSupprimer} aria-label={`Supprimer ${p.titre}`} title="Supprimer">
            <Trait name="corbeille" size={20} />
          </button>
        )}
      </td>
    </tr>
  );
}

/** Une case du tableau : on clique, on tape, Entrée passe à la ligne suivante, c'est enregistré. */
function Case({ p, champ, valeur, nom, classe, apres }: { p: Piece; champ: "taille" | "prix"; valeur: string; nom: string; classe: string; apres: () => void }) {
  const [texte, setTexte] = useState(valeur);
  const [connue, setConnue] = useState(valeur);
  // Ce que la base a gardé en dernier : on n'enregistre pas deux fois la même chose.
  const [garde, setGarde] = useState(valeur);
  // La base a changé (autre appareil, annulation) : la case suit, sauf pendant qu'on y écrit.
  if (valeur !== connue) {
    setConnue(valeur);
    setGarde(valeur);
    setTexte(valeur);
  }

  const garder = async (nouveau: string, precedent: string) => {
    const r = await saisir(p.id, champ, nouveau).catch(() => COUPE as Awaited<ReturnType<typeof saisir>>);
    if (r.error) {
      setTexte(precedent);
      return dire(r.error);
    }
    const retenu = champ === "prix" ? euros(r.prix ?? null) : (r.texte ?? "");
    setTexte(retenu);
    setGarde(retenu);
    dire(
      r.etape === "pret" && p.etape === "finir" ? "Enregistré. Cet article est prêt, publiez-le quand vous voulez." : "Enregistré",
      precedent || champ !== "prix" ? () => void garder(precedent, retenu) : undefined,
    );
    apres();
  };

  return (
    <td className={classe}>
      <input
        className={cn("rv-case rv-nu rv-num", !texte && p.etape !== "vendu" && "rv-vide")}
        data-k={champ}
        value={texte}
        placeholder={p.etape === "vendu" ? "" : `${nom} ?`}
        aria-label={`${nom} de ${p.titre}`}
        autoComplete="off"
        enterKeyHint="next"
        inputMode={champ === "prix" ? "decimal" : undefined}
        onFocus={(e) => e.target.select()}
        onChange={(e) => setTexte(e.target.value)}
        onBlur={() => {
          if (texte.trim() !== garde.trim()) void garder(texte, garde);
        }}
        onKeyDown={(e) => {
          const el = e.currentTarget;
          if (e.key === "Escape") {
            setTexte(garde);
            requestAnimationFrame(() => el.blur());
          }
          if (!["Enter", "ArrowDown", "ArrowUp"].includes(e.key)) return;
          e.preventDefault();
          caseVoisine(el, e.key === "ArrowUp" ? -1 : 1);
        }}
      />
    </td>
  );
}
