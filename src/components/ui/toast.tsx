"use client";

import { useEffect, useState } from "react";

interface Message {
  texte: string;
  annuler?: () => void;
  cle: number;
}
/** Envoyé à chaque message : LiveSync y reconnaît un enregistrement fait sur cet appareil. */
export const CANAL = "vendia:toast";
/** Un long enregistrement avance sur cet appareil, sans message : les photos qui arrivent viennent d'ici. */
export const ICI = "vendia:ici";

/** Un mot bref en bas de l'écran, avec « Annuler » quand c'est possible. */
export function dire(texte: string, annuler?: () => void) {
  window.dispatchEvent(new CustomEvent(CANAL, { detail: { texte, annuler, cle: Date.now() + Math.random() } satisfies Message }));
}

/** À poser une seule fois, dans le cadre de l'application. */
export function Toasts() {
  const [m, setM] = useState<Message | null>(null);
  useEffect(() => {
    let fin: ReturnType<typeof setTimeout>;
    const recu = (e: Event) => {
      const suivant = (e as CustomEvent<Message>).detail;
      setM(suivant);
      clearTimeout(fin);
      fin = setTimeout(() => setM(null), suivant.annuler ? 7000 : 3200);
    };
    window.addEventListener(CANAL, recu);
    return () => {
      window.removeEventListener(CANAL, recu);
      clearTimeout(fin);
    };
  }, []);
  return (
    <div role="status" aria-live="polite">
      {m ? (
        <div key={m.cle} className="rv-toast">
          {m.texte}
          {m.annuler ? (
            <button
              type="button"
              onClick={() => {
                m.annuler!();
                setM(null);
              }}
            >
              Annuler
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
