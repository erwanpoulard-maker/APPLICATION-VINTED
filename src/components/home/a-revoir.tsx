import Link from "next/link";
import type { AnnonceARevoir } from "@/lib/data/publishing";
import { formatCents } from "@/lib/money";
import { Rubrique } from "./rubrique";

const MONTREES = 5;

/** Les annonces en ligne depuis longtemps, et ce que Vendia propose pour chacune. */
export function ARevoir({ annonces }: { annonces: AnnonceARevoir[] }) {
  if (!annonces.length) return null;
  const reste = annonces.length - MONTREES;
  return (
    <Rubrique titre="À réexaminer" note={String(annonces.length)} lien={{ href: "/rappels", nom: "Tout revoir" }}>
      <ul className="rv-lignes">
        {annonces.slice(0, MONTREES).map((a) => (
          <li key={a.itemId}>
            <Link href="/rappels">
              <b className="rv-num">{a.numero ?? "–"}</b>
              <span>
                {a.titre}
                <small>{a.depuis}</small>
              </span>
              <small>{a.propose ?? (a.prix != null ? formatCents(a.prix, { round: a.prix % 100 === 0 }) : null)}</small>
            </Link>
          </li>
        ))}
      </ul>
      {reste > 0 ? (
        <p className="m-0 mt-3 text-subtle">
          Et {reste} {reste > 1 ? "autres" : "autre"}.
        </p>
      ) : null}
    </Rubrique>
  );
}
