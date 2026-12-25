"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { Button } from "@/components/ui/button";
import { creerCompte, type InscriptionState } from "./actions";

const INPUT = "h-12 border-2 bg-white px-3.5 text-base";

export function InscriptionForm({ remise, bouton }: { remise: string | null; bouton: string }) {
  const [state, action, pending] = useActionState<InscriptionState, FormData>(creerCompte, {});
  const [visible, setVisible] = useState(false);
  if (state.confirmer) return <p className="m-0 border border-ciel bg-pin-soft px-3 py-2 text-pin-ink">Presque fini : ouvrez l’e-mail envoyé à {state.email} et cliquez sur le lien.</p>;
  return (
    <form action={action} className="flex flex-col gap-3">
      {remise ? <input type="hidden" name="remise" value={remise} /> : null}
      <label className="flex flex-col gap-1.5 text-base font-bold">
        Adresse e-mail
        <input key={state.email} type="email" name="email" required autoComplete="email" defaultValue={state.email} className={INPUT} />
      </label>
      <label className="flex flex-col gap-1.5 text-base font-bold">
        Mot de passe
        <input type={visible ? "text" : "password"} name="password" required minLength={8} autoComplete="new-password" className={INPUT} />
        <span className="text-xs font-normal text-subtle">8 caractères au moins.</span>
      </label>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={visible} onChange={(e) => setVisible(e.target.checked)} />
        Voir le mot de passe
      </label>
      {state.error ? <p className="m-0 text-sm font-bold text-danger">{state.error}</p> : null}
      {state.existe ? (
        <p className="m-0 text-sm font-bold text-danger">
          Cette adresse a déjà un compte.{" "}
          <Link href="/connexion" className="rv-lien">
            Se connecter
          </Link>
        </p>
      ) : null}
      <Button type="submit" variant="primary" disabled={pending}>
        {pending ? "Création…" : bouton}
      </Button>
    </form>
  );
}
