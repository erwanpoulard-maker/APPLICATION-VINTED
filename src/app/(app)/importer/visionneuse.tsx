"use client";

import { useCallback, useEffect, useRef, type ReactNode } from "react";
import { Trait, type TraitName } from "@/components/ui/icons";
import type { PhotoSeance } from "@/lib/photos/seance";
import type { PhotoView } from "@/lib/vision/types";

const VUES: Partial<Record<PhotoView, string>> = {
  ensemble: "Vêtement entier",
  dos: "Dos",
  porte: "Porté",
  etiquette_marque: "Étiquette de marque",
  etiquette_taille: "Étiquette de taille",
  etiquette_composition: "Composition",
  detail: "Détail",
  defaut: "Défaut",
  mesure: "Mesure",
};
const HEURE = new Intl.DateTimeFormat("fr-FR", { hour: "numeric", minute: "2-digit", timeZone: "Europe/Paris" });

export interface Geste {
  nom: string;
  trait: TraitName;
  faire: () => void;
}

/** Une photo en grand, et tout ce qu'on peut en faire, écrit en toutes lettres. */
export function Visionneuse({
  photo,
  titre,
  rang,
  total,
  vue,
  gestes,
  voisine,
  fermer,
}: {
  photo: PhotoSeance;
  titre: ReactNode;
  rang: number;
  total: number;
  vue?: PhotoView;
  gestes: Geste[];
  /** Passe à la photo d'à côté, d'un vêtement au suivant. */
  voisine: (pas: 1 | -1) => (() => void) | null;
  fermer: () => void;
}) {
  const boite = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    boite.current?.showModal();
  }, []);
  // L'adresse de la grande image ne vit que le temps de la montrer.
  const montrer = useCallback(
    (img: HTMLImageElement | null) => {
      if (!img) return;
      const url = URL.createObjectURL(photo.versions.display);
      img.src = url;
      return () => URL.revokeObjectURL(url);
    },
    [photo],
  );
  const avant = voisine(-1);
  const apres = voisine(1);
  const heure = photo.date.takenAt ? HEURE.format(new Date(photo.date.takenAt)).replace(":", " h ") : null;

  return (
    <dialog
      ref={boite}
      className="rv-voir"
      aria-label="Photo en grand"
      onClose={fermer}
      onClick={(e) => e.target === e.currentTarget && boite.current?.close()}
      onKeyDown={(e) => {
        if (e.key === "ArrowLeft") avant?.();
        if (e.key === "ArrowRight") apres?.();
      }}
    >
      <figure>
        {/* eslint-disable-next-line @next/next/no-img-element -- photo encore dans le navigateur */}
        <img ref={montrer} alt={photo.name} />
        <button type="button" onClick={() => avant?.()} disabled={!avant} aria-label="Photo précédente">
          <Trait name="gauche" />
        </button>
        <button type="button" onClick={() => apres?.()} disabled={!apres} aria-label="Photo suivante">
          <Trait name="droite" />
        </button>
      </figure>
      <div>
        <header>
          <div>
            <h2>{titre}</h2>
            <p>
              {[`Photo ${rang} sur ${total}`, vue && VUES[vue], heure].filter(Boolean).join(", ")}
            </p>
          </div>
          <button type="button" onClick={() => boite.current?.close()} aria-label="Fermer">
            <Trait name="fermer" />
          </button>
        </header>
        <ul>
          {gestes.map((g) => (
            <li key={g.nom}>
              <button type="button" onClick={g.faire}>
                <Trait name={g.trait} size={20} />
                {g.nom}
              </button>
            </li>
          ))}
        </ul>
      </div>
    </dialog>
  );
}
