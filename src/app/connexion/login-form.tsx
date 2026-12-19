"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { sendMagicLink, type LoginState } from "./actions";

export function LoginForm() {
  const [state, action, pending] = useActionState<LoginState, FormData>(sendMagicLink, {});
  if (state.sent) {
    return <p className="m-0 rounded-md border border-[#bfe0d0] bg-pin-soft px-3 py-2 text-sm text-pin-ink">Lien envoyé. Ouvrez votre messagerie et cliquez dessus.</p>;
  }
  return (
    <form action={action} className="flex flex-col gap-3">
      <label className="flex flex-col gap-1.5 text-[13px] font-[550]">
        Adresse e-mail
        <input
          type="email"
          name="email"
          required
          autoComplete="email"
          className="h-11 rounded-xl border border-line-strong bg-white px-3.5 text-sm outline-none focus:border-pin"
        />
      </label>
      {state.error ? <p className="m-0 text-sm text-warn-ink">{state.error}</p> : null}
      <Button type="submit" variant="primary" disabled={pending}>
        {pending ? "Envoi…" : "Recevoir le lien"}
      </Button>
    </form>
  );
}
