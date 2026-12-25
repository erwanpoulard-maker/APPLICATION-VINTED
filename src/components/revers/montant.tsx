"use client";

import { useState, useTransition } from "react";
import { saisirMontant, type Montant } from "@/app/(app)/argent/actions";
import { dire } from "@/components/ui/toast";
import { formatCentsShort, parseEurosToCents } from "@/lib/money";

/** Un montant modifiable sur place : on tape, on sort du champ (ou Entrée), c'est enregistré. */
export function ChampMontant({ itemId, champ, cents, label, onChange }: { itemId: string; champ: Montant; cents: number | null; label: string; onChange?: (cents: number | null) => void }) {
  const [texte, setTexte] = useState(formatCentsShort(cents));
  const [garde, setGarde] = useState(cents);
  const [pending, start] = useTransition();

  const enregistrer = () => {
    const lu = texte.replace("€", "").trim() ? parseEurosToCents(texte) : null;
    const illisible = texte.trim() !== "" && lu == null;
    const voulu = lu ?? (champ === "achat" ? null : 0);
    if (!illisible && voulu === garde) return setTexte(formatCentsShort(garde));
    start(async () => {
      const r = await saisirMontant(itemId, champ, texte);
      if (r.error) {
        dire(r.error);
        setTexte(formatCentsShort(garde));
        return;
      }
      setGarde(voulu);
      setTexte(formatCentsShort(voulu));
      onChange?.(voulu);
      dire("Enregistré");
    });
  };

  return (
    <span className="rv-montantcourt rv-num">
      <input
        className="rv-nu"
        inputMode="decimal"
        autoComplete="off"
        aria-label={label}
        placeholder={champ === "achat" ? "?" : "0"}
        value={texte}
        readOnly={pending}
        onFocus={(e) => e.currentTarget.select()}
        onChange={(e) => setTexte(e.target.value)}
        onBlur={enregistrer}
        onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
      />
      <span aria-hidden="true">€</span>
    </span>
  );
}
