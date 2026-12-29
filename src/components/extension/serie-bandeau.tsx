"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { dire } from "@/components/ui/toast";
import { plural } from "@/lib/text/plural";
import { useEnvoi } from "./envoi-vinted";

/** Pendant que Vinted se remplit, sur toutes les pages : où en est la série. « À publier » la montre déjà en grand. */
export function SerieBandeau() {
  const { serie, enCours, finie, ici, interrompue, preparation, panne, nomDe, lancer, arreter } = useEnvoi();
  const pathname = usePathname();
  if (!serie || pathname === "/publication" || !(ici || interrompue)) return null;
  if (!enCours && !finie && !panne) return null;
  const code = serie.codes[serie.index];
  const reprendre = () => void lancer(serie.codes.map((c) => ({ code: c, titre: nomDe(c) ?? c })), serie.index, serie.id);

  return (
    <div role="status" className="rv-serie">
      <b>{finie ? `${plural(serie.total, "brouillon(s)")} sur Vinted` : `Brouillon ${serie.index + 1} sur ${serie.total}`}</b>
      <span>
        {finie
          ? "Relisez-les dans votre compte Vinted et publiez-les vous-même."
          : panne
            ? `Problème : ${panne}.`
            : interrompue
              ? "La page a été rechargée, la série attend."
              : (preparation ?? (nomDe(code) ? `Vinted se remplit : ${nomDe(code)}.` : "Vinted se remplit tout seul. Gardez Vendia ouvert."))}
      </span>
      {!finie && (panne || interrompue) ? (
        <button type="button" className="rv-lien" onClick={reprendre}>
          Continuer
        </button>
      ) : enCours ? (
        <button type="button" className="rv-lien" onClick={() => void arreter().then(() => dire("Série arrêtée. Pour la reprendre, ouvrez la page Vinted."))}>
          Arrêter
        </button>
      ) : null}
      <Link href="/publication" className="rv-lien">
        {finie ? "Je les ai publiés" : "Suivre"}
      </Link>
    </div>
  );
}
