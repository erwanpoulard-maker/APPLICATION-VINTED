"use client";

import { useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Case, COUPE, useRelire } from "@/components/revers/case";
import { CaseNumero } from "@/components/revers/numero";
import { Vignette } from "@/components/revers/photo";
import { Vendu } from "@/components/revers/vendu";
import { Trait } from "@/components/ui/icons";
import { dire } from "@/components/ui/toast";
import { cleNumero, comparerNumeros, numerosEnDouble, proposerNumero } from "@/lib/domain/numero";
import { direManque } from "@/lib/revers/etapes";
import { direJour, parJour } from "@/lib/revers/jours";
import { etiquette, type Piece } from "@/lib/revers/piece";
import { resteAilleurs } from "@/lib/revers/questions";
import { plural } from "@/lib/text/plural";
import { saisir } from "./saisie-actions";
import { moveItem } from "./status-actions";
import { useSupprimer } from "./supprimer";

export type Tri = "jour" | "numero";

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
  brouillons,
  coches,
  cocher,
  relire,
}: {
  pieces: Piece[];
  /** Tous les articles de la boutique : pour proposer le bon numéro et repérer les doubles. */
  toutes?: Piece[];
  aujourdhui: string;
  tri?: Tri;
  /** Codes des articles déjà en brouillon sur Vinted. */
  brouillons?: ReadonlySet<string>;
  /** Les articles cochés (par identifiant), et comment en changer un. Sans eux, pas de cases à cocher. */
  coches?: ReadonlySet<string>;
  cocher?: (p: Piece, oui: boolean) => void;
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
            {cocher ? <th className="rv-coche" aria-label="Choisir" /> : null}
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
                <th colSpan={cocher ? 8 : 7} scope="rowgroup">
                  {direJour(g.jour, aujourdhui)} <span>{plural(g.pieces.length, "article(s)")}</span>
                </th>
              </tr>
            ) : null}
            {g.pieces.map((p) => {
              const numero = numeros.actuels.get(p.id) ?? null;
              return (
                <Ligne
                  key={p.id}
                  p={p}
                  brouillon={!!brouillons?.has(p.code)}
                  coche={!!coches?.has(p.id)}
                  onCoche={cocher ? (oui) => cocher(p, oui) : undefined}
                  onVendu={setVend}
                  onSupprimer={enCours ? undefined : () => supprimer([{ id: p.id, enVente: p.etape === "vente" }], relire)}
                  apres={apres}
                >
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

function Ligne({
  p,
  children,
  brouillon,
  coche,
  onCoche,
  onVendu,
  onSupprimer,
  apres,
}: {
  p: Piece;
  /** La case du numéro. */
  children: React.ReactNode;
  brouillon: boolean;
  coche: boolean;
  onCoche?: (oui: boolean) => void;
  onVendu: (p: Piece) => void;
  onSupprimer?: () => void;
  apres: () => void;
}) {
  const router = useRouter();
  const fiche = `/articles/${encodeURIComponent(p.code)}`;
  const ailleurs = p.etape === "finir" ? resteAilleurs(p) : [];
  // L'extension a enregistré son brouillon sur Vinted : il reste à le publier là-bas, puis à le dire ici.
  const enBrouillon = brouillon && (p.etape === "finir" || p.etape === "pret");
  const passer = async (vers: "expedie" | "publie", retour: "vendu" | "pret", mot: string) => {
    const r = await moveItem(p.id, vers).catch(() => COUPE);
    if (r.error) return dire(r.error);
    dire(mot, () => void moveItem(p.id, retour).then(apres));
    apres();
  };
  return (
    <tr
      data-coche={coche || undefined}
      onDoubleClick={(e) => {
        if (!(e.target as Element).closest("input,a,button")) router.push(`${fiche}/modifier?retour=/articles`);
      }}
    >
      {onCoche ? (
        <td className="rv-coche">
          {p.etape === "vendu" ? null : (
            <label>
              <input type="checkbox" checked={coche} onChange={(e) => onCoche(e.target.checked)} aria-label={`Choisir ${p.titre}`} />
            </label>
          )}
        </td>
      ) : null}
      <td className="rv-v">
        <Link href={fiche} tabIndex={-1} aria-hidden="true">
          <Vignette src={p.mini} />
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
      <Case p={p} champ="taille" classe="rv-tl" apres={apres} />
      <Case p={p} champ="prix" classe="rv-pr" apres={apres} />
      <td className="rv-st">
        <span>
          <i className="rv-coin" data-st={p.etape} aria-hidden="true" />
          {p.statut === "vendu" ? "À expédier" : enBrouillon ? "En brouillon" : etiquette(p)}
        </span>
        {p.etape === "vente" ? (
          <button type="button" className="rv-petit" onClick={() => onVendu(p)}>
            C’est vendu
          </button>
        ) : p.statut === "vendu" ? (
          <button type="button" className="rv-petit" onClick={() => void passer("expedie", "vendu", "Noté : expédié.")}>
            Colis déposé
          </button>
        ) : enBrouillon ? (
          <button type="button" className="rv-petit" title="Vous avez publié ce brouillon sur Vinted" onClick={() => void passer("publie", "pret", "Noté : en vente.")}>
            C’est en ligne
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
