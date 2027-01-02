import Link from "next/link";
import type { SaleRow } from "@/lib/domain/books";
import { formatCents } from "@/lib/money";
import { direJour, jourDe } from "@/lib/revers/jours";
import { Rubrique } from "./rubrique";

export function DernieresVentes({ interne, ventes, aujourdhui }: { interne: boolean; ventes: SaleRow[]; aujourdhui: string }) {
  return (
    <Rubrique titre="Dernières ventes" lien={interne && ventes.length ? { href: "/argent", nom: "Voir l’argent" } : undefined}>
      {ventes.length ? (
        <ul className="rv-lignes">
          {ventes.map((v) => (
            <li key={`${v.code}-${v.soldAt}`}>
              <Link href={`/articles/${encodeURIComponent(v.code)}`}>
                <b className="rv-num">{v.numero ?? "–"}</b>
                <span>
                  {v.title ?? "Sans titre"}
                  <small>{direJour(jourDe(v.soldAt), aujourdhui)}</small>
                </span>
                <b className="rv-num">{formatCents(v.amountCents, { round: v.amountCents % 100 === 0 })}</b>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="rv-rien">Aucune vente notée pour l’instant. Quand un article part, touchez « C’est vendu » dans le tableau.</p>
      )}
    </Rubrique>
  );
}
