"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { moveItem } from "@/app/(app)/articles/status-actions";
import { formatCents, formatCentsShort, parseEurosToCents } from "@/lib/money";
import { Photo } from "./photo";

export interface AVendre {
  id: string;
  titre: string;
  prix: number | null;
  img: string | null;
}

/** « C'est vendu » : on confirme la somme reçue, c'est noté, et on peut revenir en arrière. */
export function Vendu({ article: a, onClose }: { article: AVendre; onClose: () => void }) {
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const champ = useRef<HTMLInputElement>(null);
  const [texte, setTexte] = useState(formatCentsShort(a.prix));
  const [somme, setSomme] = useState<number | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [pending, start] = useTransition();

  useEffect(() => {
    dialog.current?.showModal();
    champ.current?.select();
  }, []);

  const vendre = () => {
    const cents = parseEurosToCents(texte.replace("€", ""));
    if (cents == null || cents <= 0) return setErreur("Tapez la somme reçue, par exemple 16 ou 12,50.");
    start(async () => {
      const r = await moveItem(a.id, "vendu", cents);
      if (r.error) return setErreur(r.error);
      setErreur(null);
      setSomme(cents);
    });
  };
  const annuler = () =>
    start(async () => {
      const r = await moveItem(a.id, "publie");
      if (r.error) return setErreur(r.error);
      dialog.current?.close();
    });
  // La liste derrière ne se relit qu'à la fermeture : la ligne ne disparaît pas pendant qu'on lit.
  const ferme = () => {
    if (somme != null) router.refresh();
    onClose();
  };

  return (
    <dialog ref={dialog} className="rv-vendu" aria-label={somme == null ? "Noter la vente" : "Vente notée"} onClose={ferme} onClick={(e) => e.target === e.currentTarget && dialog.current?.close()}>
      <div className="rv-vente" data-fait={somme != null || undefined}>
        <div className="rv-image">
          <Photo src={a.img} />
        </div>
        {somme == null ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              vendre();
            }}
          >
            <p>{a.titre}</p>
            <label htmlFor="vendu-prix">Vendu combien ?</label>
            <div className="rv-montant rv-num">
              <input
                id="vendu-prix"
                ref={champ}
                className="rv-nu"
                inputMode="decimal"
                autoComplete="off"
                value={texte}
                onChange={(e) => {
                  setTexte(e.target.value);
                  setErreur(null);
                }}
              />
              <span aria-hidden="true">€</span>
            </div>
            <p role="alert" className="text-danger">
              {erreur}
            </p>
            <div className="rv-suivre">
              <button className="rv-btn rv-k rv-revers" disabled={pending}>
                {pending ? "Un instant" : "C’est vendu"}
              </button>
              <button type="button" className="rv-lien" onClick={() => dialog.current?.close()}>
                Annuler
              </button>
            </div>
          </form>
        ) : (
          <div role="status">
            <p>{a.titre}</p>
            <h2>Vendu {formatCents(somme, { round: somme % 100 === 0 })}</h2>
            <p>{erreur ?? "C’est noté dans vos ventes. Il reste à déposer le colis."}</p>
            <div className="rv-suivre">
              <button type="button" className="rv-btn rv-b rv-revers" autoFocus onClick={() => dialog.current?.close()}>
                Fermer
              </button>
              <button type="button" className="rv-lien" disabled={pending} onClick={annuler}>
                Annuler la vente
              </button>
            </div>
          </div>
        )}
      </div>
    </dialog>
  );
}
