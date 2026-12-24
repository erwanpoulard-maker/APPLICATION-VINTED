import Link from "next/link";
import { ButtonLink } from "@/components/ui/button";
import { LogoV } from "@/components/ui/icons";
import { plural } from "@/lib/text/plural";

const ETAPES = [
  ["Photographiez", "Toutes les photos d’une séance d’un coup. Vendia reconnaît chaque vêtement et crée un article pour chacun."],
  ["Vérifiez", "Taille, marque, prix : Vendia lit les étiquettes, vous corrigez ce qui ne va pas."],
  ["Publiez", "Vendia remplit les brouillons sur Vinted. Vous relisez et vous publiez, vous seul."],
] as const;

/** Premier passage : rien dans Vendia. Trois phrases, un seul bouton. */
export function Bienvenue({ photosToSort = 0 }: { photosToSort?: number }) {
  return (
    <section aria-label="Bienvenue" className="rv-plein relative flex min-h-[calc(100svh-var(--bar)-var(--dock))] flex-col justify-between gap-10 overflow-hidden bg-pin px-[max(16px,4vw)] py-[6vh] text-white">
      <LogoV className="pointer-events-none absolute -right-[6vw] -bottom-[14vh] h-[78vh] opacity-20 max-md:h-[44vh]" />
      <div className="relative flex flex-col items-start gap-6">
        <h2 className="rv-x m-0 max-w-[9em] text-[clamp(44px,8vw,128px)] leading-[.86]!">Votre boutique est vide</h2>
        <p className="m-0 max-w-[30em] text-[20px]">
          {photosToSort ? `${plural(photosToSort, "photo(s)")} attendent d’être rangées dans un article.` : "Commencez par une séance photo : les articles se créent tout seuls."}
        </p>
        <div className="flex flex-wrap items-center gap-6">
          <ButtonLink href={photosToSort ? "/regroupement" : "/importer"} variant="primary" className="rv-b">
            {photosToSort ? "Trier mes photos" : "Importer mes photos"}
          </ButtonLink>
          <Link href="/extension" className="rv-lien no-underline">
            Installer l’extension Vinted
          </Link>
        </div>
      </div>
      <ol className="relative m-0 grid list-none gap-x-10 gap-y-6 p-0 md:grid-cols-3">
        {ETAPES.map(([titre, texte]) => (
          <li key={titre} className="border-t-2 border-white pt-3">
            <b className="text-[20px]">{titre}</b>
            <p className="m-0 mt-1">{texte}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}
