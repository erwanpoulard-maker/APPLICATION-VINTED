"use client";

import { useId } from "react";

/** Le mètre ruban : on fait glisser le curseur pour choisir un prix entier, en euros. */
export function Metre({
  valeur,
  max,
  onChange,
  zone,
  children,
  autoFocus,
}: {
  /** En centimes. */
  valeur: number;
  /** Dernière graduation, en euros. */
  max: number;
  onChange: (cents: number) => void;
  /** Bande grisée : du prix plancher au prix visé, en centimes. */
  zone?: [number, number];
  /** Le prix écrit au-dessus du curseur. */
  children: React.ReactNode;
  autoFocus?: boolean;
}) {
  const id = useId();
  const pc = (euros: number) => `${Math.min(100, Math.max(0, (euros / max) * 100))}%`;
  const chiffres = max > 120 ? 25 : max > 45 ? 10 : 5;
  const fin = max > 120 ? 5 : 1;
  const traits = Array.from({ length: Math.floor(max / fin) + 1 }, (_, i) => i * fin);
  return (
    <div className="rv-metre" style={{ "--p": pc(valeur / 100) } as React.CSSProperties}>
      {children}
      <div className="rv-ruban" aria-hidden="true">
        {zone ? <u style={{ left: pc(zone[0] / 100), right: `calc(100% - ${pc(zone[1] / 100)})` }} /> : null}
        {traits.map((e) => (
          <i key={e} style={{ left: pc(e), height: e % (fin * 5) ? 11 : 24 }} />
        ))}
        {traits
          .filter((e) => e && e !== max && e % chiffres === 0)
          .map((e) => (
            <b key={e} style={{ left: pc(e) }}>
              {e}
            </b>
          ))}
      </div>
      <input
        id={id}
        type="range"
        min={0}
        max={max}
        step={1}
        value={Math.min(max, Math.max(1, Math.round(valeur / 100)))}
        autoFocus={autoFocus}
        aria-label="Prix en euros"
        onChange={(e) => onChange(Math.max(1, Number(e.target.value)) * 100)}
      />
    </div>
  );
}

/** Longueur du ruban : assez pour monter d'un tiers, arrondie à 5 €. */
export const longueurRuban = (cents: number) => Math.max(20, Math.ceil((cents / 100) * 1.6 / 5) * 5);
