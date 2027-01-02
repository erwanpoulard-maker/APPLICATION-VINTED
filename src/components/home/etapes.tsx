import Link from "next/link";
import { formatCents } from "@/lib/money";
import { ETAPES } from "@/lib/revers/etapes";
import type { Piece } from "@/lib/revers/piece";
import { plural } from "@/lib/text/plural";

/** Où en sont les articles : un chiffre par étape, et la porte vers la liste qui va avec. */
export function Etapes({ interne, stock, vendus, encaisse, mois }: { interne: boolean; stock: Piece[]; vendus: number; encaisse: number; mois: string }) {
  const somme = (l: Piece[]) => formatCents(l.reduce((s, p) => s + (p.prix ?? 0), 0), { round: true });
  return (
    <nav aria-label="Vos articles par étape" className="rv-comptes">
      {ETAPES.filter((e) => e.cle !== "vendu").map((e) => {
        const l = stock.filter((p) => p.etape === e.cle);
        return (
          <Link key={e.cle} href={`/articles?etape=${e.cle}`} className="rv-revers" data-st={e.cle}>
            <b className="rv-num">{l.length}</b>
            <span>{e.tous}</span>
            <small>{e.cle === "finir" ? "quand vous voulez" : l.length ? `${somme(l)} au total` : "aucun"}</small>
          </Link>
        );
      })}
      <Link href={interne ? "/argent" : "/articles?etape=vendu"} className="rv-revers" data-st="vendu">
        <b className="rv-num">{vendus}</b>
        <span>{plural(vendus, "Vendu(s)").replace(/^\d+ /, "")}</span>
        <small>{vendus ? `${formatCents(encaisse, { round: true })} en ${mois}` : `en ${mois}`}</small>
      </Link>
    </nav>
  );
}
