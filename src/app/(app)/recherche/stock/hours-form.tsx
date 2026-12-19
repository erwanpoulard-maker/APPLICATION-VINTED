"use client";

import { useState, useTransition } from "react";
import { saveStockHours } from "./actions";

const CHOICES = [3, 6, 12, 24];

/** Fréquence des vérifications automatiques (pour chaque produit suivi). */
export function HoursForm({ hours }: { hours: number }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="flex flex-col gap-1.5 text-sm">
      <div className="flex flex-wrap items-center gap-1.5">
        <span>Revérifier chaque produit toutes les</span>
        {CHOICES.map((h) => (
          <button
            key={h}
            type="button"
            disabled={pending}
            aria-pressed={h === hours}
            onClick={() =>
              start(async () => {
                setError(null);
                const r = await saveStockHours(h);
                if (r.error) setError(r.error);
              })
            }
            className={h === hours ? "rounded-full border border-pin bg-pin px-3 py-1 text-white" : "rounded-full border border-line-strong px-3 py-1 hover:bg-sunken"}
          >
            {h} h
          </button>
        ))}
      </div>
      <p className="m-0 text-xs text-subtle">Plus souvent = alerte plus tôt, mais plus de pages Temu ouvertes : 6 h convient à la plupart des produits.</p>
      {error ? <p className="m-0 text-xs text-[#a1281b]">{error}</p> : null}
    </div>
  );
}
