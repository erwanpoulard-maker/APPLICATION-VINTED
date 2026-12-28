import { useId, type ReactNode } from "react";
import Link from "next/link";

/** Une rubrique de l'accueil : son titre, une précision, et le lien vers la page entière. */
export function Rubrique({ titre, note, lien, children }: { titre: string; note?: string; lien?: { href: string; nom: string }; children: ReactNode }) {
  const id = useId();
  return (
    <section aria-labelledby={id} className="rv-rubrique">
      <header>
        <h2 id={id}>{titre}</h2>
        {note ? <span>{note}</span> : null}
        {lien ? (
          <Link href={lien.href} className="rv-lien">
            {lien.nom}
          </Link>
        ) : null}
      </header>
      {children}
    </section>
  );
}
