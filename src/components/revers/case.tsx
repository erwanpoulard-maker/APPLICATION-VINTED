"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { saisir } from "@/app/(app)/articles/saisie-actions";
import { cn } from "@/components/ui/cn";
import { dire } from "@/components/ui/toast";
import { euros, type Piece } from "@/lib/revers/piece";
import { caseVoisine } from "./numero";

export const COUPE = { error: "Connexion perdue : ce n’est pas enregistré." };

/** Relit la page quand la saisie s'est calmée : quinze cases d'affilée ne la rechargent pas quinze fois. */
export function useRelire(relire?: () => void) {
  const router = useRouter();
  const attente = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(attente.current), []);
  return () => {
    clearTimeout(attente.current);
    attente.current = setTimeout(relire ?? (() => router.refresh()), 700);
  };
}

const NOMS = { taille: "Taille", prix: "Prix", achat: "Prix d’achat" };

/** Une case du tableau : on clique, on tape, Entrée passe à la ligne suivante, c'est enregistré. */
export function Case({
  p,
  champ,
  classe,
  apres,
}: {
  p: Pick<Piece, "id" | "titre" | "etape" | "taille" | "prix" | "achat">;
  champ: keyof typeof NOMS;
  classe: string;
  apres: () => void;
}) {
  const valeur = champ === "taille" ? (p.taille ?? "") : euros(p[champ]);
  const [texte, setTexte] = useState(valeur);
  const [connue, setConnue] = useState(valeur);
  // Ce que la base a gardé en dernier : on n'enregistre pas deux fois la même chose.
  const [garde, setGarde] = useState(valeur);
  // La base a changé (autre appareil, annulation) : la case suit, sauf pendant qu'on y écrit.
  if (valeur !== connue) {
    setConnue(valeur);
    setGarde(valeur);
    setTexte(valeur);
  }
  // Le prix d'achat ne sert qu'à compter le bénéfice : on peut le laisser vide.
  const attendu = champ !== "achat" && p.etape !== "vendu";

  const garder = async (nouveau: string, precedent: string) => {
    const r = await saisir(p.id, champ, nouveau).catch(() => COUPE as Awaited<ReturnType<typeof saisir>>);
    if (r.error) {
      setTexte(precedent);
      return dire(r.error);
    }
    const retenu = champ === "taille" ? (r.texte ?? "") : euros(r.prix ?? null);
    setTexte(retenu);
    setGarde(retenu);
    dire(
      r.etape === "pret" && p.etape === "finir" ? "Enregistré. Cet article est prêt, publiez-le quand vous voulez." : "Enregistré",
      precedent || champ !== "prix" ? () => void garder(precedent, retenu) : undefined,
    );
    apres();
  };

  return (
    <td className={classe}>
      <input
        className={cn("rv-case rv-nu rv-num", !texte && attendu && "rv-vide")}
        data-k={champ}
        value={texte}
        placeholder={attendu ? `${NOMS[champ]} ?` : champ === "achat" ? "à noter" : ""}
        aria-label={`${NOMS[champ]} de ${p.titre}`}
        autoComplete="off"
        enterKeyHint="next"
        inputMode={champ === "taille" ? undefined : "decimal"}
        onFocus={(e) => e.target.select()}
        onChange={(e) => setTexte(e.target.value)}
        onBlur={() => {
          if (texte.trim() !== garde.trim()) void garder(texte, garde);
        }}
        onKeyDown={(e) => {
          const el = e.currentTarget;
          if (e.key === "Escape") {
            setTexte(garde);
            requestAnimationFrame(() => el.blur());
          }
          if (!["Enter", "ArrowDown", "ArrowUp"].includes(e.key)) return;
          e.preventDefault();
          caseVoisine(el, e.key === "ArrowUp" ? -1 : 1);
        }}
      />
    </td>
  );
}
