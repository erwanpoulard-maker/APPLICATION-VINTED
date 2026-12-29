"use client";

import { useSyncExternalStore } from "react";

const CLE = "pli-import-retouche";
const suivre = (relire: () => void) => {
  window.addEventListener("storage", relire);
  return () => window.removeEventListener("storage", relire);
};

/** La retouche automatique : un choix gardé sur cet appareil, éteint tant qu'on ne l'a pas demandé. */
export function useRetouche(): [boolean, (oui: boolean) => void] {
  const oui = useSyncExternalStore(suivre, () => localStorage.getItem(CLE) === "1", () => false);
  return [
    oui,
    (nouveau) => {
      localStorage.setItem(CLE, nouveau ? "1" : "0");
      // « storage » n'arrive tout seul que dans les autres onglets.
      window.dispatchEvent(new Event("storage"));
    },
  ];
}

/** Deux réglages qu'on touche rarement, repliés sous la séance. */
export function Options({
  marque,
  changerMarque,
  marques,
  retouche,
  changerRetouche,
}: {
  marque: string;
  changerMarque: (m: string) => void;
  marques: string[];
  retouche: boolean;
  changerRetouche: (oui: boolean) => void;
}) {
  return (
    <details className="rv-options">
      <summary className="rv-lien">Réglages de l’import</summary>
      <label>
        <b>Tout vient de la même marque ?</b> Elle sera notée sur les vêtements dont aucune étiquette n’est lisible.
        <input list="marques-connues" value={marque} onChange={(e) => changerMarque(e.target.value)} placeholder="Par exemple Levi’s" autoComplete="off" />
        <datalist id="marques-connues">
          {marques.map((m) => (
            <option key={m} value={m} />
          ))}
        </datalist>
      </label>
      <label className="rv-cocher">
        <input type="checkbox" checked={retouche} onChange={(e) => changerRetouche(e.target.checked)} />
        <span>
          <b>Retouche douce automatique.</b> Lumière, couleurs et cadrage. L’original est gardé, vous pouvez y revenir sur la fiche.
        </span>
      </label>
    </details>
  );
}
