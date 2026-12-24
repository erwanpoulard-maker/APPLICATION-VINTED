"use client";

import { useActionState, useState } from "react";
import { Button } from "@/components/ui/button";
import { changerAcces, creerLien, reglerEssai, type ChangerState, type EssaiState, type LienState } from "./inscrits-actions";

const LABEL = "flex flex-col gap-1.5 text-sm font-bold";

export function NouveauLien() {
  const [state, action, pending] = useActionState<LienState, FormData>(creerLien, {});
  return (
    <form action={action} className="flex flex-col gap-3">
      <p className="m-0 text-sm text-muted">À 100 %, la personne utilise Vendia gratuitement, sans date de fin. En dessous, elle commence par l’essai et garde sa remise pour l’abonnement.</p>
      <div className="flex flex-wrap items-end gap-3">
        <label className={LABEL}>
          Pour qui
          <input name="label" maxLength={60} placeholder="Mon frère" className="w-48" />
        </label>
        <label className={LABEL}>
          Remise en %
          <input name="percent" type="number" min={1} max={100} defaultValue={100} required className="w-28" />
        </label>
        <label className={LABEL}>
          Nombre de personnes
          <input name="uses" type="number" min={1} max={1000} defaultValue={1} required className="w-28" />
        </label>
        <Button type="submit" variant="primary" disabled={pending}>
          {pending ? "Création…" : "Créer le lien"}
        </Button>
      </div>
      {state.error ? <p className="m-0 border px-2 py-1 text-xs tone-orange">{state.error}</p> : null}
      {state.code ? (
        <p className="m-0 flex flex-wrap items-center gap-3 bg-pin-soft px-3 py-2 text-sm text-pin-ink">
          Lien créé. <CopierLien code={state.code} />
        </p>
      ) : null}
    </form>
  );
}

export function CopierLien({ code }: { code: string }) {
  const [etat, setEtat] = useState<"" | "copie" | "montre">("");
  const lien = () => `${window.location.origin}/inscription?remise=${code}`;
  if (etat === "montre") return <input readOnly value={lien()} aria-label="Lien de remise" onFocus={(e) => e.target.select()} className="w-72" />;
  return (
    <button
      type="button"
      className="rv-lien text-sm"
      onClick={() =>
        navigator.clipboard.writeText(lien()).then(
          () => setEtat("copie"),
          () => setEtat("montre"),
        )
      }
    >
      {etat === "copie" ? "Copié" : "Copier le lien"}
    </button>
  );
}

export function EssaiForm({ days, max }: { days: number; max: number }) {
  const [state, action, pending] = useActionState<EssaiState, FormData>(reglerEssai, {});
  return (
    <form action={action} className="flex flex-col gap-3">
      <div className="flex flex-wrap items-end gap-3">
        <label className={LABEL}>
          Durée de l’essai, en jours
          <input name="days" type="number" min={1} max={90} defaultValue={days} required className="w-28" />
        </label>
        <label className={LABEL}>
          Essais en même temps
          <input name="max" type="number" min={0} max={1000} defaultValue={max} required className="w-28" />
        </label>
        <Button type="submit" disabled={pending}>
          {pending ? "Enregistrement…" : "Enregistrer"}
        </Button>
        {state.saved ? <span className="text-xs text-pin-ink">Enregistré</span> : null}
      </div>
      <p className="m-0 text-xs text-subtle">À 0, plus personne ne peut commencer un essai ; vos liens à 100 % marchent toujours.</p>
      {state.error ? <p className="m-0 border px-2 py-1 text-xs tone-orange">{state.error}</p> : null}
    </form>
  );
}

export function Changer({ user, status, label }: { user: string; status: "offert" | "coupe"; label: string }) {
  const [state, action, pending] = useActionState<ChangerState, FormData>(changerAcces, {});
  return (
    <form action={action}>
      <input type="hidden" name="user" value={user} />
      <input type="hidden" name="status" value={status} />
      <button type="submit" className="rv-lien text-sm" disabled={pending}>
        {pending ? "Un instant…" : label}
      </button>
      {state.error ? <p className="m-0 mt-1 text-xs text-danger">{state.error}</p> : null}
    </form>
  );
}
