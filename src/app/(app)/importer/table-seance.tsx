"use client";

import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { cn } from "@/components/ui/cn";
import { CHAMPS, teinte, type Champ } from "@/lib/revers/champs";
import { plural } from "@/lib/text/plural";

/** vide : rien encore ; tas : les photos arrivent ; heure : rangées par heure ; vetements : un panneau par vêtement. */
export type PhaseSeance = "vide" | "tas" | "heure" | "vetements";
export interface PhotoTable {
  id: string;
  url?: string;
}
export interface GroupeTable {
  key: string;
  ids: string[];
  nom: string | null;
}
export interface Decor {
  src: string;
  /** Pas encore détouré : la photo entière, dans un cadre blanc. */
  entiere: boolean;
}
interface Place {
  x: number;
  y: number;
  l: number;
  r: number;
  z: number;
}

const COULEURS = Object.keys(CHAMPS) as Champ[];
/** Toujours la même couleur pour le même rang, ici et sur les cartes en dessous. */
export const couleurDuRang = (i: number): Champ => COULEURS[i % COULEURS.length];

/** Hasard stable : une photo garde sa place dans le tas d'un rendu à l'autre. */
const alea = (i: number) => {
  const s = Math.sin(i * 91.7 + 3) * 4375.5;
  return s - Math.floor(s);
};

/** Le plus grand format qui fait tenir `n` cases (proportion `p` = hauteur / largeur) dans la surface. */
function grille(n: number, w: number, h: number, p: number, ecart: number) {
  let mieux = { c: 1, l: 0 };
  for (let c = 1; c <= n; c++) {
    const rangs = Math.ceil(n / c);
    const l = Math.min((w - ecart * (c - 1)) / c, (h - ecart * (rangs - 1)) / rangs / p);
    if (l > mieux.l) mieux = { c, l };
  }
  return mieux;
}

function places(phase: PhaseSeance, photos: PhotoTable[], groupes: GroupeTable[], cases: Boite[], w: number, h: number): Map<string, Place> {
  const out = new Map<string, Place>();
  const bord = w < 768 ? 14 : 26;
  if (phase === "tas") {
    const l = Math.min(w * 0.24, h * 0.42) * Math.min(1, Math.sqrt(14 / Math.max(1, photos.length)) + 0.18);
    photos.forEach((p, i) => out.set(p.id, { x: bord + alea(i) * (w - l - 2 * bord), y: bord + alea(i + 40) * Math.max(0, h - (l * 4) / 3 - 2 * bord), l, r: alea(i + 9) * 44 - 22, z: i }));
  } else if (phase === "heure") {
    const ecart = photos.length > 60 ? 4 : 10;
    const { c, l } = grille(photos.length, w - 2 * bord, h - 2 * bord, 4 / 3, ecart);
    const large = Math.min(c, photos.length) * (l + ecart) - ecart;
    photos.forEach((p, i) => out.set(p.id, { x: (w - large) / 2 + (i % c) * (l + ecart), y: bord + Math.floor(i / c) * ((l * 4) / 3 + ecart), l, r: 0, z: i }));
  } else if (phase === "vetements") {
    groupes.forEach((g, gi) => {
      const b = cases[gi];
      const n = g.ids.length;
      // Panneau tout en longueur (téléphone) : les photos à droite du nom, sinon en dessous.
      if (b.w > b.h * 2) {
        const l = (b.h - 18) * 0.75;
        const pas = n > 1 ? Math.min(l * 0.5, (b.w * 0.46 - l) / (n - 1)) : 0;
        g.ids.forEach((id, k) => out.set(id, { x: b.x + b.w - 14 - l - pas * (n - 1 - k), y: b.y + 9, l, r: 0, z: 100 + n - k }));
        return;
      }
      const tete = b.h > 170 ? 62 : 34;
      const l = Math.max(24, Math.min((b.h - tete - 20) * 0.75, b.w * (n > 1 ? 0.52 : 0.7)));
      const pas = n > 1 ? Math.min(l * 0.62, (b.w - 28 - l) / (n - 1)) : 0;
      const debut = b.x + (b.w - l - pas * (n - 1)) / 2;
      g.ids.forEach((id, k) => out.set(id, { x: debut + k * pas, y: b.y + tete + (b.h - tete - (l * 4) / 3) / 2.4, l, r: n > 1 ? (k - (n - 1) / 2) * 3 : 0, z: 100 + n - k }));
    });
  }
  return out;
}

interface Boite {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Des panneaux collés les uns aux autres ; la dernière rangée remplit toute la largeur. */
function panneaux(n: number, w: number, h: number): Boite[] {
  if (!n || !w || !h) return Array.from({ length: n }, () => ({ x: 0, y: 0, w: 0, h: 0 }));
  const c = Math.max(1, Math.min(n, w < 768 ? (n > 5 ? 2 : 1) : grille(n, w, h, 1.12, 0).c));
  const rangs = Math.ceil(n / c);
  return Array.from({ length: n }, (_, i) => {
    const r = Math.floor(i / c);
    const dans = r === rangs - 1 ? n - r * c : c;
    return { x: ((i % c) * w) / dans, y: (r * h) / rangs, w: w / dans, h: h / rangs };
  });
}

/** La table où la séance se range toute seule : le tas, puis l'heure, puis un panneau par vêtement. */
export function TableSeance({
  phase,
  photos,
  groupes,
  decor = [],
  survol,
  onPanneau,
  children,
}: {
  phase: PhaseSeance;
  photos: PhotoTable[];
  groupes: GroupeTable[];
  /** Derniers vêtements, posés sur la table tant qu'elle est vide. */
  decor?: Decor[];
  survol: boolean;
  onPanneau?: (key: string) => void;
  children: ReactNode;
}) {
  const scene = useRef<HTMLDivElement>(null);
  const [[w, h], setTaille] = useState([0, 0]);
  useEffect(() => {
    const s = scene.current;
    if (!s) return;
    const ro = new ResizeObserver(() => setTaille([s.clientWidth, s.clientHeight]));
    ro.observe(s);
    return () => ro.disconnect();
  }, []);
  const cases = useMemo(() => panneaux(groupes.length, w, h), [groupes.length, w, h]);
  const ou = useMemo(() => (w ? places(phase, photos, groupes, cases, w, h) : new Map<string, Place>()), [phase, photos, groupes, cases, w, h]);

  return (
    <div className={cn("rv-seance rv-plein", survol && "rv-survol")} data-phase={phase}>
      <div ref={scene} className="rv-plateau" aria-hidden={phase === "vetements" ? undefined : true}>
        {phase === "vide" ? (
          <>
            <div className="rv-depot" />
            {decor.slice(0, 7).map(({ src, entiere }, i) => (
              // eslint-disable-next-line @next/next/no-img-element -- lien signé temporaire
              <img key={src} src={src} alt="" className={cn("rv-decor", entiere && "rv-entiere")} style={{ "--i": i, "--n": Math.min(7, decor.length), rotate: `${alea(i + 5) * 36 - 18}deg` } as CSSProperties} />
            ))}
          </>
        ) : null}
        {groupes.map((g, i) => (
          <button
            key={g.key}
            type="button"
            tabIndex={phase === "vetements" ? 0 : -1}
            onClick={() => onPanneau?.(g.key)}
            className={cn("rv-pan", phase === "vetements" && "rv-on", cases[i].w > cases[i].h * 2 && "rv-long")}
            style={{ ...teinte(couleurDuRang(i)), left: cases[i].x, top: cases[i].y, width: cases[i].w + 0.6, height: cases[i].h + 0.6, transitionDelay: phase === "vetements" ? `${Math.min(i, 12) * 70}ms` : "0ms" }}
          >
            <b>{i + 1}</b>
            <small>{g.nom ?? plural(g.ids.length, "photo(s)")}</small>
          </button>
        ))}
        {photos.map((p, i) => {
          const o = ou.get(p.id);
          return (
            <div
              key={p.id}
              className="rv-ph"
              data-loin={o ? undefined : ""}
              style={
                {
                  width: o?.l ?? 60,
                  height: ((o?.l ?? 60) * 4) / 3,
                  zIndex: o?.z ?? 0,
                  transform: `translate(${o?.x ?? w}px, ${o?.y ?? h}px) rotate(${o?.r ?? 0}deg)`,
                  transitionDelay: `${Math.min(i * 16, 700)}ms`,
                } as CSSProperties
              }
            >
              {p.url ? (
                // eslint-disable-next-line @next/next/no-img-element -- image locale (objet Blob)
                <img src={p.url} alt="" draggable={false} />
              ) : null}
            </div>
          );
        })}
      </div>
      <div className="rv-legende">{children}</div>
    </div>
  );
}
