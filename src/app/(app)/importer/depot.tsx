"use client";

import { useEffect, useEffectEvent, useState } from "react";
import { Button } from "@/components/ui/button";
import { fichiersDeposes, PHOTO_GLISSEE } from "@/lib/photos/depot";

/** Des photos lâchées n'importe où sur la page : inutile de viser. Vrai tant qu'on les tient au-dessus. */
export function useLacher(onFichiers: (fichiers: File[]) => void, ferme: boolean): boolean {
  const [survol, setSurvol] = useState(false);
  const recevoir = useEffectEvent(onFichiers);
  useEffect(() => {
    const desFichiers = (e: DragEvent) => !!e.dataTransfer?.types.includes("Files") && !e.dataTransfer.types.includes(PHOTO_GLISSEE);
    const passer = (e: DragEvent) => {
      if (!desFichiers(e)) return;
      // Sans cela, le navigateur quitterait Vendia pour ouvrir la photo lâchée.
      e.preventDefault();
      e.dataTransfer!.dropEffect = ferme ? "none" : "copy";
      setSurvol(!ferme);
    };
    const sortir = (e: DragEvent) => {
      if (!e.relatedTarget) setSurvol(false);
    };
    const lacher = (e: DragEvent) => {
      if (!desFichiers(e)) return;
      e.preventDefault();
      setSurvol(false);
      if (!ferme) void fichiersDeposes(e.dataTransfer!).then((f) => recevoir(f));
    };
    window.addEventListener("dragover", passer);
    window.addEventListener("dragleave", sortir);
    window.addEventListener("drop", lacher);
    return () => {
      window.removeEventListener("dragover", passer);
      window.removeEventListener("dragleave", sortir);
      window.removeEventListener("drop", lacher);
    };
  }, [ferme]);
  return survol;
}

/** Une photo de la séance qu'on glisse vers un bord de l'écran fait défiler la page ; au bout de la barre du bas, elle fait défiler les vêtements. */
export function useDefilement() {
  useEffect(() => {
    let vitesse = 0;
    let quoi: Element | null = null;
    let image = 0;
    const avancer = () => {
      if (quoi) quoi.scrollLeft += vitesse;
      else window.scrollBy(0, vitesse);
      image = vitesse ? requestAnimationFrame(avancer) : 0;
    };
    /** De 0 loin des bords à 26 pixels par image tout au bout, négatif vers le début. */
    const pas = (debut: number, fin: number, zone: number) => Math.ceil((debut < zone ? debut - zone : fin < zone ? zone - fin : 0) * (26 / zone));
    const passer = (e: DragEvent) => {
      if (!e.dataTransfer?.types.includes(PHOTO_GLISSEE)) return;
      const barre = (e.target as Element).closest?.(".rv-socle");
      quoi = barre?.querySelector(".rv-pastilles") ?? null;
      vitesse = barre ? (quoi ? pas(e.clientX, innerWidth - e.clientX, 90) : 0) : pas(e.clientY, innerHeight - e.clientY, Math.min(130, innerHeight / 4));
      if (vitesse && !image) image = requestAnimationFrame(avancer);
    };
    const arreter = () => {
      vitesse = 0;
    };
    document.addEventListener("dragover", passer);
    document.addEventListener("dragend", arreter);
    document.addEventListener("drop", arreter);
    return () => {
      cancelAnimationFrame(image);
      document.removeEventListener("dragover", passer);
      document.removeEventListener("dragend", arreter);
      document.removeEventListener("drop", arreter);
    };
  }, []);
}

/** L'écran de départ : où poser ses photos, et ce qui va se passer ensuite. */
export function Depart({ survol, mot, choisir, prendre }: { survol: boolean; mot: string | null; choisir: () => void; prendre: () => void }) {
  return (
    <div className="rv-entree">
      <div className="rv-depose" data-survol={survol || undefined}>
        <p className="max-md:hidden">{survol ? "Lâchez vos photos" : "Glissez vos photos ici"}</p>
        <Button variant="primary" onClick={choisir}>
          Choisir des photos
        </Button>
        <Button className="md:hidden" onClick={prendre}>
          Prendre une photo
        </Button>
        {mot ? (
          <p role="alert" className="rv-mot">
            {mot}
          </p>
        ) : null}
      </div>
      <ol className="rv-marche">
        <li>
          <b>Vos photos en vrac</b> Un ou plusieurs vêtements d’un coup.
        </li>
        <li>
          <b>Vendia les range</b> Un cadre par vêtement, avec toutes ses photos.
        </li>
        <li>
          <b>Vous vérifiez</b> Vous tapez votre numéro et vous enregistrez. Rien n’est publié sur Vinted.
        </li>
      </ol>
    </div>
  );
}
