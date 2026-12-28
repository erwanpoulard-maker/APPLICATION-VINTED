"use client";

import Link from "next/link";
import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { gererPaiement, renoncer, resilier, sAbonner, type AboState } from "./actions";

const Erreur = ({ texte }: { texte?: string }) => (texte ? <p role="alert" className="m-0 text-sm font-bold text-danger">{texte}</p> : null);

export function PayerForm({ prix, bouton }: { prix: number; bouton: string }) {
  const [state, action, pending] = useActionState<AboState, FormData>(sAbonner, {});
  return (
    <form action={action} className="flex flex-col items-stretch gap-4">
      <input type="hidden" name="prix" value={prix} />
      <label className="flex items-start gap-3 text-sm">
        <input type="checkbox" name="accord" value="oui" required className="mt-1" />
        <span>
          J’accepte les{" "}
          <Link href="/conditions" target="_blank" className="font-bold underline">
            conditions
          </Link>{" "}
          et je demande que l’abonnement commence tout de suite.
        </span>
      </label>
      <Button type="submit" variant="primary" disabled={pending}>
        {pending ? "Ouverture du paiement…" : bouton}
      </Button>
      <Erreur texte={state.error} />
    </form>
  );
}

export function GererForm() {
  const [state, action, pending] = useActionState<AboState>(gererPaiement, {});
  return (
    <form action={action} className="flex flex-col items-start gap-2">
      <Button type="submit" disabled={pending}>
        {pending ? "Ouverture…" : "Changer de carte, voir mes factures"}
      </Button>
      <Erreur texte={state.error} />
    </form>
  );
}

export function ReprendreForm() {
  const [state, action, pending] = useActionState<AboState, FormData>(resilier, {});
  return (
    <form action={action} className="flex flex-col items-start gap-2">
      <input type="hidden" name="reprendre" value="oui" />
      <Button type="submit" variant="primary" disabled={pending}>
        {pending ? "Reprise…" : "Garder mon abonnement"}
      </Button>
      <Erreur texte={state.error} />
    </form>
  );
}

export function ResilierForm({ effet }: { effet: string }) {
  const [state, action, pending] = useActionState<AboState, FormData>(resilier, {});
  return (
    <Volet titre="Résilier mon contrat" effet={effet}>
      <form action={action} className="flex flex-col items-start gap-2">
        <Button type="submit" variant="danger" disabled={pending}>
          {pending ? "Résiliation…" : "Confirmer la résiliation"}
        </Button>
        <Erreur texte={state.error} />
      </form>
    </Volet>
  );
}

export function RenoncerForm({ effet }: { effet: string }) {
  const [state, action, pending] = useActionState<AboState>(renoncer, {});
  return (
    <Volet titre="Renoncer au contrat ici" effet={effet}>
      <form action={action} className="flex flex-col items-start gap-2">
        <Button type="submit" variant="danger" disabled={pending}>
          {pending ? "Envoi…" : "Confirmer la rétractation"}
        </Button>
        <Erreur texte={state.error} />
      </form>
    </Volet>
  );
}

function Volet({ titre, effet, children }: { titre: string; effet: string; children: React.ReactNode }) {
  return (
    <details>
      <summary className="cursor-pointer py-1.5 text-sm font-bold underline">{titre}</summary>
      <div className="flex flex-col gap-3 py-3">
        <p className="m-0 text-sm">{effet}</p>
        {children}
      </div>
    </details>
  );
}
