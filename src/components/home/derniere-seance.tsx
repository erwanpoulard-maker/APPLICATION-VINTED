import Link from "next/link";
import { ButtonLink } from "@/components/ui/button";
import { direManque } from "@/lib/revers/etapes";
import { direJour } from "@/lib/revers/jours";
import { etiquette, euros, type Piece } from "@/lib/revers/piece";
import { plural } from "@/lib/text/plural";
import { Rubrique } from "./rubrique";

const MONTRES = 7;

/** Les articles du dernier jour d'import : ce qui manque à chacun, et la porte vers le tableau pour le remplir. */
export function DerniereSeance({ jour, pieces, aujourdhui }: { jour: string; pieces: Piece[]; aujourdhui: string }) {
  const incomplet = (p: Piece) => p.etape === "finir" || !p.numero;
  const manque = pieces.filter(incomplet).length;
  // Ce qui reste à remplir passe devant, sans changer l'ordre des photos.
  const liste = [...pieces.filter(incomplet), ...pieces.filter((p) => !incomplet(p))].slice(0, MONTRES);
  return (
    <Rubrique titre="Dernière séance" note={`${direJour(jour, aujourdhui)}, ${plural(pieces.length, "article(s)")}`}>
      <ul className="rv-lignes">
        {liste.map((p) => (
          <li key={p.id}>
            <Link href={`/articles/${encodeURIComponent(p.code)}`}>
              <b className="rv-num">{p.numero ?? "–"}</b>
              <span>{p.titre}</span>
              {p.etape === "finir" ? (
                <em>{p.manque.length ? `Manque ${direManque(p.manque)}` : "À relire"}</em>
              ) : !p.numero ? (
                <em>Sans numéro</em>
              ) : (
                <small>{[etiquette(p), euros(p.prix)].filter(Boolean).join(", ")}</small>
              )}
            </Link>
          </li>
        ))}
      </ul>
      <div className="rv-suivre">
        <ButtonLink href="/articles" variant="primary">
          {manque ? "Remplir le tableau" : "Voir le tableau"}
        </ButtonLink>
        <span className="text-subtle">
          {manque ? `${plural(manque, "article(s)")} à compléter, quand vous voulez` : "Tout est rempli"}
          {pieces.length > liste.length ? `, ${plural(pieces.length - liste.length, "autre(s)")} dans le tableau` : ""}
        </span>
      </div>
    </Rubrique>
  );
}
