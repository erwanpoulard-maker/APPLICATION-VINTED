"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Vetement } from "@/components/revers/vetement";
import type { ExtensionListing } from "@/lib/extension/listing";
import { teinte } from "@/lib/revers/champs";
import { calme } from "@/lib/ui/mouvement";
import { plural } from "@/lib/text/plural";
import type { SeriesItem } from "./draft-series";
import { loadVintedListing } from "./serie-actions";

type Annonce = { listing: ExtensionListing; photos: number };
/** Une annonce déjà lue ne se recharge pas quand on revient dessus. */
const vues = new Map<string, Annonce>();

const champs = (l: ExtensionListing): [string, string][] => [
  ["Titre", l.title],
  ["Marque", l.brand],
  ["Catégorie", l.categoryPath.slice(-2).join(", ")],
  ["Taille", l.size],
  ["État", l.condition],
  ["Couleur", l.colors.join(", ")],
  ["Matière", l.materials.join(", ")],
  ["Prix", l.price ? `${l.price} €` : ""],
];

/** L'annonce telle que l'extension la remplira dans Vinted, case par case. */
export function Brouillon({ item, remplir, manqueVinted }: { item: SeriesItem; remplir: boolean; manqueVinted?: string[] }) {
  const [annonce, setAnnonce] = useState<Annonce | null>(() => vues.get(item.code) ?? null);
  const [echec, setEchec] = useState(false);
  const cases = useRef<HTMLDListElement>(null);

  useEffect(() => {
    let vivant = true;
    if (!annonce)
      loadVintedListing(item.code)
        .then((d) => {
          if (!d) return vivant && setEchec(true);
          const lue = { listing: d.listing, photos: d.photoUrls.length };
          vues.set(item.code, lue);
          if (vivant) setAnnonce(lue);
        })
        .catch(() => vivant && setEchec(true));
    return () => {
      vivant = false;
    };
  }, [annonce, item.code]);

  // Pendant la série, les cases s'écrivent l'une après l'autre, comme dans Vinted.
  useEffect(() => {
    const dl = cases.current;
    if (!remplir || !annonce || !dl || calme()) return;
    const anims = [...dl.querySelectorAll("dd")].map((dd, i) =>
      dd.animate([{ clipPath: "inset(0 100% 0 0)" }, { clipPath: "inset(0 0 0 0)" }], { duration: 420, delay: 260 + i * 240, easing: "steps(14)", fill: "backwards" }),
    );
    return () => anims.forEach((a) => a.cancel());
  }, [remplir, annonce]);

  return (
    <div className="rv-d" style={teinte(item.champ)}>
      <div className="rv-brouillon">
        <div className="rv-ph">
          <Vetement piece={item} />
        </div>
        {annonce ? (
          <dl ref={cases}>
            {champs(annonce.listing).map(([nom, valeur]) => (
              <div key={nom}>
                <dt>{nom}</dt>
                {/* Vinted accepte une annonce sans matière : ce n'est pas un oubli. */}
                <dd className={valeur ? undefined : nom === "Matière" ? "font-medium! text-subtle" : "rv-vide-case"}>{valeur || (nom === "Matière" ? "non précisée" : "à remplir")}</dd>
              </div>
            ))}
          </dl>
        ) : echec ? (
          <p className="m-0 py-6">Aperçu non chargé. L’article, lui, est bien là.</p>
        ) : (
          <div className="vd-skeleton h-[300px]" aria-hidden="true" />
        )}
        <div className="rv-fin">
          <span>{manqueVinted?.length ? `À finir sur Vinted : ${manqueVinted.join(", ")}` : annonce ? plural(annonce.photos, "photo(s)") : " "}</span>
          <Link href={`/articles/${item.code}`} className="rv-lien">
            Ouvrir l’article
          </Link>
        </div>
      </div>
    </div>
  );
}
