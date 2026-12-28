"use client";

import { useState, type KeyboardEvent } from "react";
import { cn } from "@/components/ui/cn";
import { normaliserNumero } from "@/lib/domain/numero";

/** Entrée ou flèche dans une case : la case du même genre, juste après (ou avant). */
export function caseVoisine(el: HTMLInputElement, pas: 1 | -1) {
  // La page d'avant reste en mémoire, cachée : ses cases ne comptent pas.
  const toutes = [...document.querySelectorAll<HTMLInputElement>(`input[data-k="${el.dataset.k}"]`)].filter((x) => x.offsetParent !== null);
  const suivante = toutes[toutes.indexOf(el) + pas];
  if (suivante) suivante.focus();
  else el.blur();
}

/**
 * La case « N° » : on y tape ce qu'on a écrit sur le vêtement. Vide, elle propose
 * le numéro suivant ; Entrée (ou un clic sur la proposition) le garde. Rien n'est
 * numéroté sans ce geste : quitter la case vide ne note rien.
 */
export function CaseNumero({
  valeur,
  proposer,
  garder,
  nom,
  double,
  className,
  autoFocus,
}: {
  valeur: string | null;
  /** Calculée quand on entre dans la case : la réponse précédente compte déjà. */
  proposer: () => string | null;
  /** Reçoit le numéro nettoyé, ou null si la case a été vidée. */
  garder: (numero: string | null) => void;
  /** Le titre de l'article, pour les lecteurs d'écran. */
  nom: string;
  double?: boolean;
  className?: string;
  autoFocus?: boolean;
}) {
  const connu = valeur ?? "";
  const [texte, setTexte] = useState(connu);
  const [vu, setVu] = useState(connu);
  const [idee, setIdee] = useState<string | null>(null);
  if (connu !== vu) {
    setVu(connu);
    setTexte(connu);
  }

  const noter = (brut: string) => {
    const n = normaliserNumero(brut);
    setTexte(n ?? "");
    if (n !== (valeur ?? null)) garder(n);
  };
  const clavier = (e: KeyboardEvent<HTMLInputElement>) => {
    const el = e.currentTarget;
    if (e.key === "Escape") {
      setTexte(connu);
      setIdee(null);
      requestAnimationFrame(() => el.blur());
    }
    if (!["Enter", "ArrowDown", "ArrowUp"].includes(e.key)) return;
    e.preventDefault();
    if (e.key === "Enter" && !texte.trim() && idee) noter(idee);
    caseVoisine(el, e.key === "ArrowUp" || (e.key === "Enter" && e.shiftKey) ? -1 : 1);
  };

  return (
    <span className={cn("rv-numero", double && "rv-double", className)}>
      <input
        className={cn("rv-case rv-nu rv-num", !texte && "rv-sans")}
        data-k="numero"
        value={texte}
        placeholder={idee ?? "N° ?"}
        aria-label={`Numéro de ${nom}`}
        title={double ? "Ce numéro est aussi sur un autre article" : undefined}
        autoComplete="off"
        autoCorrect="off"
        autoCapitalize="characters"
        spellCheck={false}
        enterKeyHint="next"
        maxLength={24}
        autoFocus={autoFocus}
        onFocus={(e) => {
          e.target.select();
          if (!texte.trim()) setIdee(proposer());
        }}
        onChange={(e) => setTexte(e.target.value)}
        onBlur={() => {
          setIdee(null);
          if (normaliserNumero(texte) !== (valeur ?? null)) noter(texte);
        }}
        onKeyDown={clavier}
      />
      {idee && !texte.trim() ? (
        <button
          type="button"
          tabIndex={-1}
          className="rv-idee"
          // Le doigt ou la souris ne doit pas faire quitter la case avant le clic.
          onPointerDown={(e) => e.preventDefault()}
          onMouseDown={(e) => e.preventDefault()}
          onClick={(e) => {
            const el = e.currentTarget.parentElement!.querySelector("input")!;
            noter(idee);
            setIdee(null);
            caseVoisine(el, 1);
          }}
        >
          Garder {idee}
        </button>
      ) : null}
      {double ? <small>en double</small> : null}
    </span>
  );
}
