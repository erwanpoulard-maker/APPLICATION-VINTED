"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import type { Offre } from "@/lib/abonnement/regles";
import { formatCentsInput } from "@/lib/money";
import { enregistrerOffre, type OffreState } from "./offre-actions";

const LABEL = "flex flex-col gap-1.5 text-sm font-bold";

export function OffreForm({ offre }: { offre: Offre }) {
  const [state, action, pending] = useActionState<OffreState, FormData>(enregistrerOffre, {});
  const v = state.valeurs;
  const champ = (nom: keyof NonNullable<OffreState["valeurs"]>, initial: string) => ({ name: nom, defaultValue: v?.[nom] ?? initial });
  return (
    <form action={action} className="flex flex-col gap-4">
      <label className={LABEL}>
        Prix par mois, en euros
        <input {...champ("prix", formatCentsInput(offre.price_cents) ?? "")} inputMode="decimal" required className="w-28" />
        <span className="text-xs font-normal text-subtle">Un nouveau prix vaut pour les prochains abonnés. Les abonnés actuels gardent le leur.</span>
      </label>
      <p className="m-0 text-sm text-muted">Vos coordonnées s’affichent à tout le monde sur la page « Conditions et mentions légales » : la loi le demande pour vendre en ligne.</p>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className={LABEL}>
          Nom de l’entreprise
          <input {...champ("nom", offre.seller_name)} maxLength={120} />
        </label>
        <label className={LABEL}>
          SIREN ou SIRET
          <input {...champ("siren", offre.seller_siren)} maxLength={20} />
        </label>
        <label className={`${LABEL} sm:col-span-2`}>
          Adresse
          <textarea {...champ("adresse", offre.seller_address)} maxLength={300} rows={2} />
        </label>
        <label className={LABEL}>
          E-mail pour les clients
          <input {...champ("email", offre.seller_email)} type="email" maxLength={120} />
        </label>
        <label className={LABEL}>
          Téléphone
          <input {...champ("telephone", offre.seller_phone)} type="tel" maxLength={30} />
        </label>
        <label className={LABEL}>
          Mention sur la TVA
          <input {...champ("tva", offre.seller_vat)} maxLength={120} />
          <span className="text-xs font-normal text-subtle">À demander à votre comptable.</span>
        </label>
        <label className={LABEL}>
          Médiateur de la consommation
          <input {...champ("mediateur", offre.seller_mediator)} maxLength={300} />
          <span className="text-xs font-normal text-subtle">Son nom et son site. Obligatoire pour vendre à des particuliers.</span>
        </label>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" variant="primary" disabled={pending}>
          {pending ? "Enregistrement…" : "Enregistrer"}
        </Button>
        {state.saved ? <span className="text-xs text-pin-ink">Enregistré</span> : null}
        {state.error ? <p className="m-0 border px-2 py-1 text-xs tone-orange">{state.error}</p> : null}
      </div>
    </form>
  );
}
