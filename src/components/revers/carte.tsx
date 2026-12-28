import Link from "next/link";
import { cn } from "@/components/ui/cn";
import { direManque } from "@/lib/revers/etapes";
import { etiquette, euros, type Piece } from "@/lib/revers/piece";
import { Photo } from "./photo";

/**
 * Un article en image : sa vraie photo, son numéro, et ce qu'il attend.
 * Le coin replié dit où il en est : bleu quand il est prêt, noir quand il est en ligne.
 */
export function Carte({ p }: { p: Piece }) {
  return (
    <Link href={`/articles/${encodeURIComponent(p.code)}`} className="rv-carton">
      <span className="rv-cadre rv-revers" data-st={p.etape}>
        <Photo src={p.img} />
      </span>
      <span className="rv-dit">
        <span className="rv-num">{[p.numero && `N° ${p.numero}`, etiquette(p)].filter(Boolean).join(", ")}</span>
        <strong>{p.titre}</strong>
        {p.etape === "finir" ? (
          <small className={cn(p.manque.length > 0 && "rv-manque")}>{p.manque.length ? `Manque ${direManque(p.manque)}` : "À relire"}</small>
        ) : (
          <small>{[p.taille, euros(p.prix)].filter(Boolean).join(", ")}</small>
        )}
      </span>
    </Link>
  );
}
