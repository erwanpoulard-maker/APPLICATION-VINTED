"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Trait } from "@/components/ui/icons";
import { animerVetement } from "@/components/revers/toile";
import { Vetement } from "@/components/revers/vetement";
import { cn } from "@/components/ui/cn";
import { formatCents } from "@/lib/money";
import { CHAMPS, rgb, teinte, type Champ } from "@/lib/revers/champs";
import { usePrix } from "./prix";

const DERNIERE_VUE = "vendia-articles-vue";

/** Le haut de la fiche : le vêtement en très grand sur sa couleur, son prix derrière, ses photos en bas. */
export function Scene({
  titre,
  champ,
  img,
  decoupe,
  photos,
  prev,
  next,
}: {
  titre: string;
  champ: Champ;
  img: string | null;
  /** Vrai quand `img` est le vêtement détouré (sinon la photo entière). */
  decoupe: boolean;
  photos: { id: string; display: string | null; thumb: string | null }[];
  prev: string | null;
  next: string | null;
}) {
  const { prix } = usePrix();
  const [montree, setMontree] = useState<string | null>(null);
  const [retour, setRetour] = useState("/articles");
  const boite = useRef<HTMLDivElement>(null);
  const photo = photos.find((p) => p.id === montree);

  useEffect(() => {
    try {
      // Retour à la liste telle qu'on l'a quittée (filtre, vitrine ou tableau).
      const vue = sessionStorage.getItem(DERNIERE_VUE);
      // eslint-disable-next-line react-hooks/set-state-in-effect -- lu dans le navigateur, une seule fois
      if (vue?.startsWith("/articles")) setRetour(vue);
    } catch {}
  }, []);

  const cle = img ? new URL(img, "http://x").pathname : "";
  useEffect(() => {
    const b = boite.current;
    const image = b?.querySelector<HTMLImageElement>("img.rv-gar");
    if (!b || !image || !decoupe) return;
    const cv = document.createElement("canvas");
    cv.setAttribute("aria-hidden", "true");
    image.after(cv);
    const arreter = animerVetement(cv, image, rgb(CHAMPS[champ].verso), 640);
    return () => {
      arreter();
      cv.remove();
    };
  }, [cle, decoupe, champ]);

  return (
    <div className="rv-pan-couleur" style={teinte(champ)}>
      <div className="rv-scene" ref={boite}>
        <Link className="rv-retour" href={retour}>
          <Trait name="gauche" />
          Articles
        </Link>
        <div className="rv-autour">
          {prev ? (
            <Link href={`/articles/${encodeURIComponent(prev)}`} aria-label={`Article précédent, ${prev}`} title={`${prev} (flèche gauche)`}>
              <Trait name="gauche" />
            </Link>
          ) : null}
          {next ? (
            <Link href={`/articles/${encodeURIComponent(next)}`} aria-label={`Article suivant, ${next}`} title={`${next} (flèche droite)`}>
              <Trait name="droite" />
            </Link>
          ) : null}
        </div>
        <span className="rv-gros rv-num" aria-hidden="true" data-long={prix != null && prix % 100 !== 0 ? "" : undefined}>
          {prix != null ? formatCents(prix, { round: prix % 100 === 0 }) : "?"}
        </span>
        {img ? (
          // eslint-disable-next-line @next/next/no-img-element -- lien signé temporaire vers le stockage privé
          <img className={cn("rv-gar", !decoupe && "rv-entiere")} src={img} alt={titre} draggable={false} />
        ) : (
          <div className="absolute inset-[24%_20%_34%]">
            <Vetement piece={{ img: null, aDetourer: null }} />
          </div>
        )}
        {photo?.display ? (
          // eslint-disable-next-line @next/next/no-img-element -- lien signé temporaire vers le stockage privé
          <img className="rv-photo" src={photo.display} alt="Photo d’origine" />
        ) : null}
        {photos.length ? (
          <div className="rv-vignettes">
            {decoupe && img ? (
              <button type="button" className="rv-d" aria-pressed={!photo} aria-label="Vêtement détouré" onClick={() => setMontree(null)}>
                {/* eslint-disable-next-line @next/next/no-img-element -- lien signé temporaire vers le stockage privé */}
                <img src={img} alt="" />
              </button>
            ) : null}
            {photos.map((p, i) =>
              p.thumb ? (
                <button key={p.id} type="button" aria-pressed={p.id === montree} aria-label={`Photo ${i + 1}`} onClick={() => setMontree(p.id === montree ? null : p.id)}>
                  {/* eslint-disable-next-line @next/next/no-img-element -- lien signé temporaire vers le stockage privé */}
                  <img src={p.thumb} alt="" />
                </button>
              ) : null,
            )}
          </div>
        ) : null}
      </div>
    </div>
  );
}
