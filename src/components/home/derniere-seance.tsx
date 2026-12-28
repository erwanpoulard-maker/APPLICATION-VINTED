import Link from "next/link";
import { ButtonLink } from "@/components/ui/button";
import { cn } from "@/components/ui/cn";
import { teinte } from "@/lib/revers/champs";
import { direManque } from "@/lib/revers/etapes";
import { direJour } from "@/lib/revers/jours";
import type { Piece } from "@/lib/revers/piece";
import { formatCents } from "@/lib/money";
import { plural } from "@/lib/text/plural";

const MONTRES = 4;
const incomplet = (p: Piece) => p.etape === "finir" || !p.numero;

/** Les articles du dernier jour d'import, ce qui leur manque, et la porte vers le tableau pour le remplir. */
export function DerniereSeance({ jour, pieces, aujourdhui }: { jour: string; pieces: Piece[]; aujourdhui: string }) {
  const manque = pieces.filter(incomplet);
  // Ceux qui attendent encore quelque chose d'abord ; le reste suit dans l'ordre des photos.
  const montres = [...manque, ...pieces.filter((p) => !incomplet(p))].slice(0, MONTRES);
  const reste = pieces.length - montres.length;
  return (
    <section className="rv-derniere" aria-labelledby="derniere-seance">
      <p>Dernière séance</p>
      <h2 id="derniere-seance">{direJour(jour, aujourdhui)}</h2>
      <p>
        {plural(pieces.length, "article(s)")}, {manque.length ? `${manque.length} à compléter quand vous voulez` : "tout est rempli"}
      </p>
      <ul>
        {montres.map((p) => (
          <li key={p.id}>
            <Link href={`/articles/${encodeURIComponent(p.code)}`} className="rv-ligne">
              <span className={cn("rv-vignette", p.aDetourer && "rv-pleine")} style={teinte(p.champ)}>
                {/* eslint-disable-next-line @next/next/no-img-element -- lien signé temporaire */}
                {p.mini ? <img src={p.mini} alt="" loading="lazy" /> : null}
              </span>
              <span className="rv-n">
                {p.titre}
                <small>
                  {[p.numero && `N° ${p.numero}`, p.manque.length ? `manque ${direManque(p.manque)}` : p.numero ? formatCents(p.prix, { round: true }) : "sans numéro"].filter(Boolean).join(", ")}
                </small>
              </span>
            </Link>
          </li>
        ))}
      </ul>
      <div className="rv-suivre">
        <ButtonLink href="/articles" variant="primary">
          {manque.length ? "Remplir le tableau" : "Voir les articles"}
        </ButtonLink>
        {reste > 0 ? <span>et {plural(reste, "autre(s)")}</span> : null}
      </div>
    </section>
  );
}
