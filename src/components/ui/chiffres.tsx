import type { ReactNode } from "react";

/** Quelques chiffres sur une ligne : le nom, la somme, une précision. Lisibles, jamais géants. */
export function Chiffres({ liste }: { liste: { nom: string; valeur: ReactNode; note?: ReactNode }[] }) {
  return (
    <dl className="rv-chiffres">
      {liste.map((c) => (
        <div key={c.nom}>
          <dt>{c.nom}</dt>
          <dd className="rv-num">{c.valeur}</dd>
          {c.note ? <dd className="rv-note">{c.note}</dd> : null}
        </div>
      ))}
    </dl>
  );
}
