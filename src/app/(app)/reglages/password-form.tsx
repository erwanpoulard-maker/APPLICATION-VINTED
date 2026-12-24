"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { savePassword, type PasswordFormState } from "./actions";

const INPUT =
  "h-[38px] w-full max-w-xs border border-line-strong bg-surface px-3 text-sm text-ink outline-none focus:border-pin ";

export function PasswordForm() {
  const [state, action, pending] = useActionState<PasswordFormState, FormData>(savePassword, {});
  return (
    <form action={action} className="flex flex-col gap-3">
      <p className="m-0 text-sm text-muted">
        Sur iPhone, le lien reçu par e-mail s’ouvre hors de Vendia. Choisissez ici un mot de passe, puis connectez-vous sur votre téléphone avec votre e-mail et ce mot de passe.
      </p>
      <label className="flex flex-col gap-1.5 text-sm font-bold">
        Nouveau mot de passe
        <input type="password" name="password" required minLength={8} autoComplete="new-password" className={INPUT} />
      </label>
      <label className="flex flex-col gap-1.5 text-sm font-bold">
        Le même, une seconde fois
        <input type="password" name="confirm" required minLength={8} autoComplete="new-password" className={INPUT} />
      </label>
      <span className="flex items-center gap-2">
        <Button type="submit" disabled={pending}>
          {pending ? "Enregistrement…" : "Enregistrer le mot de passe"}
        </Button>
        {state.saved ? <span className="text-xs text-pin-ink">Enregistré. Vous pouvez vous connecter sur iPhone.</span> : null}
      </span>
      {state.error ? <p className="m-0 border px-2 py-1 text-xs tone-orange">{state.error}</p> : null}
    </form>
  );
}
