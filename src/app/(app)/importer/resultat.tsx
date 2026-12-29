"use client";

import Link from "next/link";
import { Button } from "@/components/ui/button";
import type { Piece } from "@/lib/revers/piece";
import { plural } from "@/lib/text/plural";
import { Tableau } from "../articles/tableau";
import type { Enregistre } from "./use-enregistrer";

/** Après l'enregistrement : les articles, déjà dans le tableau, prêts à recevoir taille et prix. */
export function Resultat({
  fait,
  pieces,
  aujourdhui,
  attente,
  encore,
}: {
  fait: Enregistre;
  pieces: Piece[];
  aujourdhui: string;
  /** Le tableau se relit : les articles tout neufs n'y sont pas encore. */
  attente: boolean;
  encore: () => void;
}) {
  const siens = new Set([...fait.crees, ...fait.completes]);
  const montres = pieces.filter((p) => siens.has(p.id));
  const dits = [fait.crees.length ? plural(fait.crees.length, "article(s) enregistré(s)") : "", fait.ajoutees ? plural(fait.ajoutees, "photo(s) ajoutée(s)") : ""].filter(Boolean);
  return (
    <>
      <header className="rv-tete" role="status">
        <div>
          <h1>{dits.join(", ") || "C’est enregistré"}</h1>
          <p>Taille et prix se tapent directement ici, maintenant ou plus tard. Rien n’est publié sur Vinted.</p>
        </div>
        <div className="rv-droite">
          <Button variant="primary" onClick={encore}>
            Importer d’autres photos
          </Button>
          <Link href="/articles" className="rv-lien">
            Tous les articles
          </Link>
        </div>
      </header>
      <div className="rv-dedans">
        {montres.length ? (
          <Tableau pieces={montres} toutes={pieces} aujourdhui={aujourdhui} />
        ) : attente ? (
          <div aria-hidden="true">
            {[...siens].map((id) => (
              <div key={id} className="mb-px h-[68px] bg-sunken" />
            ))}
          </div>
        ) : (
          <p>
            Ils sont dans <Link href="/articles">vos articles</Link>.
          </p>
        )}
      </div>
    </>
  );
}
