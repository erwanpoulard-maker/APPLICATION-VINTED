"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Vetement } from "@/components/revers/vetement";
import { formatCentsShort } from "@/lib/money";
import { teinte } from "@/lib/revers/champs";
import { pave } from "@/lib/revers/pave";
import type { Piece } from "@/lib/revers/piece";

export type Pavee = Pick<Piece, "code" | "titre" | "champ" | "img" | "aDetourer"> & { valeur: number; vendu: boolean };

/** Toute la vitrine d'un coup d'œil : chaque article occupe la place de son prix. */
export function Valeur({ pieces }: { pieces: Pavee[] }) {
  const zone = useRef<HTMLDivElement>(null);
  const [ratio, setRatio] = useState(2.6);
  useEffect(() => {
    const z = zone.current;
    if (!z) return;
    const ro = new ResizeObserver(() => z.clientHeight && setRatio(z.clientWidth / z.clientHeight));
    ro.observe(z);
    return () => ro.disconnect();
  }, []);
  return (
    <div ref={zone} className="rv-valeur rv-plein" role="list" aria-label="Chaque article en vente, à la taille de son prix">
      {pave(pieces, ratio).map(({ a, x, y, w, h }) => (
        <Link
          key={a.code}
          role="listitem"
          className="rv-revers"
          data-st={a.vendu ? "vendu" : "vente"}
          href={`/articles/${a.code}`}
          aria-label={`${a.titre}, ${formatCentsShort(a.valeur)} €${a.vendu ? ", vendu" : ""}`}
          style={{ ...teinte(a.champ), left: `${x}%`, top: `${y}%`, width: `calc(${w}% + .6px)`, height: `calc(${h}% + .6px)` }}
        >
          <Vetement piece={a} />
          <b className="rv-num">{formatCentsShort(a.valeur)} €</b>
          {a.vendu ? <span>Vendu</span> : null}
        </Link>
      ))}
    </div>
  );
}
