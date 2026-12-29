"use client";

import { useState, useTransition } from "react";
import { saveSaleBuyer } from "./actions";

/** Pseudo de l'acheteur, modifiable sur place (Entrée ou sortie du champ pour enregistrer). */
export function BuyerCell({ code, buyer, payment, editable }: { code: string; buyer: string | null; payment: string; editable: boolean }) {
  const [value, setValue] = useState(buyer ?? "");
  const [pending, start] = useTransition();
  const [state, setState] = useState<"" | "ok" | "err">("");
  if (!editable) return <span className="text-subtle">—</span>;
  const save = () => {
    if ((buyer ?? "") === value) return;
    start(async () => {
      const r = await saveSaleBuyer(code, value, payment);
      setState(r.error ? "err" : "ok");
    });
  };
  return (
    <input
      value={value}
      onChange={(e) => {
        setValue(e.target.value);
        setState("");
      }}
      onBlur={save}
      onKeyDown={(e) => e.key === "Enter" && (e.currentTarget as HTMLInputElement).blur()}
      placeholder="à noter"
      aria-label={`Acheteur de ${code}`}
      disabled={pending}
      autoComplete="off"
      data-etat={state || undefined}
      className="rv-case rv-nu"
    />
  );
}
