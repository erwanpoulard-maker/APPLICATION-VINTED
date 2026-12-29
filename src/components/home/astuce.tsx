import Link from "next/link";
import { ButtonLink } from "@/components/ui/button";
import { astuceDuJour } from "@/lib/advice/seasons";

/** Tout en bas de l'accueil : une idée pour les prochains achats, et la porte vers les conseils. */
export function Astuce({ jour }: { jour: string }) {
  const { titre, texte } = astuceDuJour(jour);
  return (
    <aside className="rv-astuce rv-revers" aria-label="Petite astuce">
      <div>
        <p>Petite astuce pour vos achats</p>
        <h2>{titre}</h2>
        <p>{texte}</p>
      </div>
      <div className="rv-suivre">
        <ButtonLink href="/saisons">Voir la fiche des saisons</ButtonLink>
        <Link href="/conseils" className="rv-lien">
          Tous les conseils
        </Link>
      </div>
    </aside>
  );
}
