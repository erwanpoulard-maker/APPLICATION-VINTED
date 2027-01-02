"use client";

import { useLayoutEffect, useRef, useState, type ComponentProps } from "react";
import { cn } from "@/components/ui/cn";
import { formatEuroShort } from "@/lib/domain/pricing";
import { formatCentsShort, parseEurosToCents } from "@/lib/money";

/**
 * Un prix qu'on tape à même le grand chiffre : « 15 € » au repos, « 15 » tout
 * sélectionné dès qu'on y entre. `onCents` suit la frappe ; null = vide ou illisible.
 */
export function ChampPrix({
  cents,
  onCents,
  ajuste,
  className,
  ...reste
}: { cents: number | null; onCents: (cents: number | null) => void; /** La case se resserre autour du prix. */ ajuste?: boolean } & Omit<
  ComponentProps<"input">,
  "value" | "onChange" | "onFocus" | "onBlur" | "ref" | "style"
>) {
  const champ = useRef<HTMLInputElement>(null);
  const [ecrit, setEcrit] = useState<string | null>(null);
  const dedans = ecrit != null;
  // Sélectionné dans le même geste que l'entrée : plus tard, le premier chiffre tapé serait avalé.
  useLayoutEffect(() => {
    if (dedans) champ.current?.select();
  }, [dedans]);
  const texte = ecrit ?? (cents != null ? formatEuroShort(cents) : "");
  return (
    <input
      ref={champ}
      className={cn("rv-nu", className)}
      inputMode="decimal"
      enterKeyHint="done"
      autoComplete="off"
      value={texte}
      style={ajuste ? { width: `${texte.length * 0.74 + 0.4}em` } : undefined}
      onFocus={() => setEcrit(cents != null ? formatCentsShort(cents) : "")}
      onChange={(e) => {
        setEcrit(e.target.value);
        const c = parseEurosToCents(e.target.value);
        onCents(c != null && c > 0 ? c : null);
      }}
      onBlur={() => setEcrit(null)}
      {...reste}
    />
  );
}
