"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Vetement } from "@/components/revers/vetement";
import { cn } from "@/components/ui/cn";
import { teinte } from "@/lib/revers/champs";
import { direManque, ETAPES, type Etape } from "@/lib/revers/etapes";
import { parJour } from "@/lib/revers/jours";
import type { Piece } from "@/lib/revers/piece";
import { etiquette, euros, Tableau, type Tri } from "./tableau";
import { noterListe, VUE_COOKIE, type VueArticles } from "./vue";

type Filtre = Etape | "tous";
const FILTRES: { cle: Filtre; nom: string }[] = [{ cle: "tous", nom: "Tous" }, ...ETAPES.map((e) => ({ cle: e.cle, nom: e.tous }))];

/** Tous les articles : en tableau (on tape directement dedans) ou en vitrine (grandes images). */
export function Mur({ pieces, etape, vue: vueInitiale, tri: triInitial, aujourdhui }: { pieces: Piece[]; etape: Filtre; vue: VueArticles; tri: Tri; aujourdhui: string }) {
  const [filtre, setFiltre] = useState<Filtre>(etape);
  const [vue, setVue] = useState<VueArticles>(vueInitiale);
  const [tri, setTri] = useState<Tri>(triInitial);
  const montres = useMemo(() => (filtre === "tous" ? pieces : pieces.filter((p) => p.etape === filtre)), [pieces, filtre]);

  // L'adresse suit les boutons : on peut recharger, ou revenir d'une fiche, sans perdre sa place.
  useEffect(() => {
    const q = new URLSearchParams();
    if (filtre !== "tous") q.set("etape", filtre);
    if (vue === "vitrine") q.set("vue", vue);
    else if (tri === "numero") q.set("tri", tri);
    const adresse = `/articles${q.size ? `?${q}` : ""}`;
    if (location.pathname === "/articles" && adresse !== location.pathname + location.search) window.history.replaceState(null, "", adresse);
    noterListe(adresse);
  }, [filtre, vue, tri]);

  const montrer = (v: VueArticles) => {
    setVue(v);
    // Son choix est gardé sur cet appareil.
    document.cookie = `${VUE_COOKIE}=${v}; path=/; max-age=31536000; samesite=lax`;
  };

  return (
    <>
      <div className="rv-tete">
        <h1>Articles</h1>
        <div className="rv-filtres" role="group" aria-label="Filtrer">
          {FILTRES.map((f) => (
            <button key={f.cle} type="button" aria-pressed={f.cle === filtre} onClick={() => setFiltre(f.cle)}>
              {f.nom} <span>{f.cle === "tous" ? pieces.length : pieces.filter((p) => p.etape === f.cle).length}</span>
            </button>
          ))}
        </div>
        <div className="rv-droite flex justify-between gap-x-1.5 gap-y-1 max-md:w-full md:flex-wrap md:gap-x-6">
          {vue === "tableau" ? (
            <div className="rv-filtres" role="group" aria-label="Ranger">
              <button type="button" aria-pressed={tri === "jour"} onClick={() => setTri("jour")}>
                Par jour
              </button>
              <button type="button" aria-pressed={tri === "numero"} onClick={() => setTri("numero")}>
                Par numéro
              </button>
            </div>
          ) : null}
          <div className="rv-filtres" role="group" aria-label="Affichage">
            <button type="button" aria-pressed={vue === "tableau"} onClick={() => montrer("tableau")}>
              Tableau
            </button>
            <button type="button" aria-pressed={vue === "vitrine"} onClick={() => montrer("vitrine")}>
              Vitrine
            </button>
          </div>
        </div>
      </div>
      {!montres.length ? (
        <EmptyState
          title={pieces.length ? "Rien ici pour l’instant" : "Aucun article"}
          action={
            pieces.length ? null : (
              <ButtonLink href="/importer" variant="primary" className="rv-noir">
                Importer des photos
              </ButtonLink>
            )
          }
        >
          {!pieces.length
            ? "Importez vos photos : Vendia les range par vêtement et crée une fiche pour chacun."
            : filtre === "vendu"
              ? "Vos ventes s’afficheront ici dès la première."
              : "Changez de filtre pour retrouver vos articles."}
        </EmptyState>
      ) : vue === "tableau" ? (
        <Tableau pieces={montres} toutes={pieces} aujourdhui={aujourdhui} tri={tri} />
      ) : (
        <Vitrine pieces={montres} />
      )}
    </>
  );
}

/** Pour finir sur une ligne pleine, quelques tuiles prennent deux places : `large-N` dit à partir de combien de colonnes. */
function larges(n: number, colonnes: number): Set<number> {
  const trous = (colonnes - (n % colonnes)) % colonnes;
  if (!trous || n <= trous) return new Set();
  const pas = Math.max(1, Math.floor(n / trous));
  return new Set(Array.from({ length: trous }, (_, k) => k * pas + (pas > 1 ? 1 : 0)));
}

function Vitrine({ pieces }: { pieces: Piece[] }) {
  const [l2, l3, l4] = useMemo(() => [2, 3, 4].map((c) => larges(pieces.length, c)), [pieces.length]);
  // Même ordre que le tableau : la dernière séance d'abord, dans l'ordre des photos.
  const rangees = useMemo(() => parJour(pieces).flatMap((g) => g.pieces), [pieces]);
  return (
    <div className="rv-mur">
      {rangees.map((p, i) => (
        <Link
          key={p.id}
          href={`/articles/${encodeURIComponent(p.code)}`}
          className={cn("rv-tuile rv-revers", l2.has(i) && "rv-l2", l3.has(i) && "rv-l3", l4.has(i) && "rv-l4")}
          data-st={p.etape}
          style={teinte(p.champ)}
        >
          <span className="rv-haut">
            {p.numero ? <b className="rv-num">{p.numero}</b> : null}
            {etiquette(p)}
          </span>
          <span className="rv-mise">
            <Vetement piece={p} />
          </span>
          <span className="rv-leg">
            <span className="flex-1">
              <strong>{p.titre}</strong>
              <small>{p.etape === "finir" ? (p.manque.length ? `Manque ${direManque(p.manque)}` : "À relire") : p.taille}</small>
            </span>
            {p.prix != null ? <span className="rv-prix rv-num">{euros(p.prix)}</span> : null}
          </span>
        </Link>
      ))}
    </div>
  );
}
