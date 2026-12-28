"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Photo } from "@/components/revers/photo";
import { Trait } from "@/components/ui/icons";
import { calme } from "@/lib/ui/mouvement";
import { derniereListe } from "../vue";

/** Le haut de la fiche : toutes les photos, en entier. On glisse de l'une à l'autre, ou on touche une vignette. */
export function Scene({
  titre,
  photos,
  prev,
  next,
}: {
  titre: string;
  photos: { id: string; display: string | null; thumb: string | null }[];
  prev: string | null;
  next: string | null;
}) {
  const [ici, setIci] = useState(0);
  const [retour, setRetour] = useState("/articles");
  const bande = useRef<HTMLDivElement>(null);

  // Retour à la liste telle qu'on l'a quittée (filtre, photos ou tableau).
  // eslint-disable-next-line react-hooks/set-state-in-effect -- lu dans le navigateur, une seule fois
  useEffect(() => setRetour(derniereListe()), []);

  const montrer = (i: number) => {
    const b = bande.current;
    b?.scrollTo({ left: i * b.clientWidth, behavior: calme() ? "auto" : "smooth" });
  };

  return (
    <div className="rv-scene">
      <div className="rv-tour">
        <Link className="rv-retour" href={retour}>
          <Trait name="gauche" />
          Articles
        </Link>
        {prev ? (
          <Link href={`/articles/${encodeURIComponent(prev)}`} aria-label="Article précédent" title="Article précédent (flèche gauche)">
            <Trait name="gauche" />
          </Link>
        ) : null}
        {next ? (
          <Link href={`/articles/${encodeURIComponent(next)}`} aria-label="Article suivant" title="Article suivant (flèche droite)">
            <Trait name="droite" />
          </Link>
        ) : null}
      </div>
      <div ref={bande} className="rv-bande" tabIndex={-1} onScroll={(e) => setIci(Math.round(e.currentTarget.scrollLeft / Math.max(1, e.currentTarget.clientWidth)))}>
        {photos.length ? photos.map((p, i) => <Photo key={p.id} src={p.display ?? p.thumb} alt={`${titre}, photo ${i + 1}`} />) : <Photo />}
      </div>
      {photos.length > 1 ? (
        <div className="rv-vignettes">
          {photos.map((p, i) => (
            <button key={p.id} type="button" aria-pressed={i === ici} aria-label={`Photo ${i + 1} sur ${photos.length}`} onClick={() => montrer(i)}>
              <Photo src={p.thumb ?? p.display} />
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
