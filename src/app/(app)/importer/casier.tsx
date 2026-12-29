"use client";

import type { DragEvent, ReactNode } from "react";
import { PHOTO_GLISSEE } from "@/lib/photos/depot";
import type { PhotoSeance } from "@/lib/photos/seance";

/** Où tomberait la photo qu'on glisse : dans quel vêtement, avant quelle photo, ou après la dernière. */
export interface Visee {
  vers: string;
  avant?: string;
  fin?: boolean;
}

/** Ce que les cadres et la barre du bas ont en commun : les photos, celles qu'on a choisies, et les gestes. */
export interface Atelier {
  photos: ReadonlyMap<string, PhotoSeance>;
  choisies: ReadonlySet<string>;
  glissee: string | null;
  visee: Visee | null;
  voir: (id: string) => void;
  choisir: (id: string, plage: boolean) => void;
  glisser: (id: string | null) => void;
  viser: (v: Visee | null) => void;
  deposer: (id: string, v: Visee) => void;
}

/** Au-dessus de la moitié droite d'une photo, on se place après elle. */
function ou(e: DragEvent, vers: string): Visee {
  const cliche = (e.target as Element).closest<HTMLElement>("[data-photo]");
  if (!cliche) return { vers };
  const { left, width } = cliche.getBoundingClientRect();
  const suivante = e.clientX > left + width / 2 ? (cliche.nextElementSibling as HTMLElement | null) : cliche;
  return { vers, avant: suivante?.dataset.photo, fin: !suivante };
}

/** Ce qu'il faut à un cadre, ou à un bouton de la barre, pour recevoir une photo glissée. */
export const accueil = (a: Atelier, vers: string) => ({
  "data-visee": a.visee?.vers === vers || undefined,
  onDragOver: (e: DragEvent) => {
    if (!a.glissee) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
    a.viser(ou(e, vers));
  },
  onDragLeave: (e: DragEvent) => {
    if (!e.currentTarget.contains(e.relatedTarget as Node | null)) a.viser(null);
  },
  onDrop: (e: DragEvent) => {
    if (!a.glissee) return;
    e.preventDefault();
    a.deposer(a.glissee, ou(e, vers));
  },
});

/** Un vêtement : son numéro et son nom d'un côté, toutes ses photos de l'autre. */
export function Casier({
  cle,
  nom,
  ids,
  entete,
  demande,
  pied,
  plie,
  atelier: a,
}: {
  cle: string;
  /** Comment le désigner : « N° A21 », ou son titre. */
  nom: string;
  ids: string[];
  entete: ReactNode;
  /** Ce que Vendia n'est pas sûr d'avoir bien fait, en haut du cadre. */
  demande?: ReactNode;
  pied: ReactNode;
  /** Il a son numéro : le coin se replie, comme sur une étiquette posée. */
  plie: boolean;
  atelier: Atelier;
}) {
  return (
    <section className="rv-casier rv-revers" data-plie={plie || undefined} aria-label={nom} {...accueil(a, cle)}>
      {demande}
      <div className="rv-entete">{entete}</div>
      <ul className="rv-planche" data-fin={(a.visee?.vers === cle && a.visee.fin) || undefined}>
        {ids.map((id, i) => (
          <Cliche key={id} id={id} nom={`photo ${i + 1}, ${nom}`} principale={i === 0 && ids.length > 1} atelier={a} />
        ))}
      </ul>
      <div className="rv-pied">{pied}</div>
    </section>
  );
}

function Cliche({ id, nom, principale, atelier: a }: { id: string; nom: string; principale: boolean; atelier: Atelier }) {
  const choisie = a.choisies.has(id);
  return (
    <li
      className="rv-cliche"
      data-photo={id}
      data-choisie={choisie || undefined}
      data-tenue={a.glissee === id || (choisie && a.glissee && a.choisies.has(a.glissee)) || undefined}
      data-avant={a.visee?.avant === id || undefined}
      draggable
      onDragStart={(e) => {
        e.dataTransfer.setData(PHOTO_GLISSEE, id);
        e.dataTransfer.effectAllowed = "move";
        // Chrome abandonne le geste si la page change au moment où il commence.
        setTimeout(() => a.glisser(id), 0);
      }}
      onDragEnd={() => a.glisser(null)}
    >
      <button type="button" onClick={(e) => (a.choisies.size ? a.choisir(id, e.shiftKey) : a.voir(id))} aria-label={`${a.choisies.size ? "Choisir" : "Voir"} la ${nom}`}>
        {/* eslint-disable-next-line @next/next/no-img-element -- photo encore dans le navigateur */}
        <img src={a.photos.get(id)?.url} alt="" draggable={false} />
      </button>
      <label title="Choisir cette photo">
        <input type="checkbox" checked={choisie} onChange={() => undefined} onClick={(e) => a.choisir(id, e.shiftKey)} aria-label={`Choisir la ${nom}`} />
      </label>
      {principale ? <span>Principale</span> : null}
    </li>
  );
}
