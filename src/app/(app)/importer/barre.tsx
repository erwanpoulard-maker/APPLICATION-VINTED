"use client";

import { useEffect, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Trait } from "@/components/ui/icons";
import { plural } from "@/lib/text/plural";
import { accueil, type Atelier } from "./casier";

export const NOUVEAU = "nouveau";
export const ECARTER = "ecarter";

export interface Destination {
  cle: string;
  nom: string;
  detail: string | null;
  url?: string;
}

/**
 * Les photos cochées, ou celle qu'on glisse : on touche (ou on lâche sur) le vêtement où elles vont.
 * Pendant qu'on glisse, elle garde la hauteur de l'autre barre : rien ne vient couvrir le cadre qu'on vise.
 */
export function BarreRanger({
  nombre,
  glisse,
  destinations,
  atelier: a,
  mettre,
  fermer,
}: {
  nombre: number;
  glisse: boolean;
  destinations: Destination[];
  atelier: Atelier;
  mettre: (vers: string) => void;
  fermer: () => void;
}) {
  const bouton = (cle: string, contenu: ReactNode) => (
    <button key={cle} type="button" className="rv-pastille" onClick={() => mettre(cle)} {...accueil(a, cle)}>
      {contenu}
    </button>
  );
  return (
    <div className="rv-vers" data-glisse={glisse || undefined} role="group" aria-label="Ranger les photos choisies">
      {glisse ? null : (
        <p>
          <b>{plural(nombre, "photo(s) choisie(s)")}.</b> {nombre > 1 ? "Les" : "La"} mettre dans{" "}:
          <button type="button" onClick={fermer} aria-label="Ne plus rien choisir">
            <Trait name="fermer" size={20} />
          </button>
        </p>
      )}
      <div className="rv-pastilles">
        {destinations.map((d) =>
          bouton(
            d.cle,
            <>
              {/* eslint-disable-next-line @next/next/no-img-element -- photo encore dans le navigateur */}
              <img src={d.url} alt="" draggable={false} />
              <span>
                <b>{d.nom}</b>
                {d.detail ? <small>{d.detail}</small> : null}
              </span>
            </>,
          ),
        )}
        {bouton(
          NOUVEAU,
          <>
            <Trait name="plus" size={20} />
            <b>Nouveau vêtement</b>
          </>,
        )}
        {bouton(
          ECARTER,
          <>
            <Trait name="corbeille" size={20} />
            <b>Écarter</b>
          </>,
        )}
      </div>
    </div>
  );
}

export interface Envoi {
  fait: number;
  total: number;
  mot: string;
}

/** En bas de la séance : ce qui va être enregistré, et le seul bouton qui compte. */
export function BarreGarder({ bilan, bouton, envoi, erreur, bloque, garder }: { bilan: string; bouton: string; envoi: Envoi | null; erreur: string | null; bloque: boolean; garder: () => void }) {
  return (
    <div className="rv-garder">
      {envoi ? (
        <div className="rv-avancee">
          <p>
            <b>
              {envoi.mot}, {envoi.fait} photo{envoi.fait > 1 ? "s" : ""} sur {envoi.total}.
            </b>{" "}
            Gardez cette page ouverte<span className="md:hidden"> et l’écran allumé</span>.
          </p>
          <Avance part={envoi.total ? envoi.fait / envoi.total : 0} />
        </div>
      ) : erreur ? (
        <p role="alert" className="rv-erreur">
          {erreur}
        </p>
      ) : (
        <p>
          <b>{bilan}.</b> Rien n’est publié sur Vinted.
        </p>
      )}
      <Button variant="primary" onClick={garder} disabled={bloque || envoi !== null}>
        {envoi ? "Un instant" : bouton}
      </Button>
    </div>
  );
}

export function Avance({ part }: { part: number }) {
  return (
    <div className="rv-avance" aria-hidden="true">
      <i style={{ transform: `scaleX(${Math.min(1, part)})` }} />
    </div>
  );
}

/** Le plus grand lot envoyé d'un coup à l'IA, et le temps qu'elle met d'habitude : 5 secondes, plus 1,7 par photo. */
const LOT = 24;
const duree = (photos: number) => 5 * Math.ceil(photos / LOT) + 1.7 * photos;

/** L'IA ne dit pas où elle en est : on montre le temps qu'elle met d'habitude. À poser avec `key={fait}`, pour repartir juste à chaque lot. */
export function Recherche({ fait, total }: { fait: number; total: number }) {
  const [secondes, setSecondes] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setSecondes((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, []);
  const lot = Math.min(LOT, total - fait);
  const reste = Math.ceil((duree(total - fait) - secondes) / 5) * 5;
  return (
    <>
      <p>
        Vendia cherche les photos du même vêtement. {reste <= 0 ? "Encore un instant." : reste > 90 ? `Environ ${Math.round(reste / 60)} minutes.` : `Environ ${reste} secondes.`}
      </p>
      <Avance part={(fait + lot * Math.min(0.95, secondes / duree(lot))) / total} />
    </>
  );
}
