"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { sendMagicLink, verifyCode, type LoginState } from "./actions";

const INPUT = "h-11 rounded-xl border border-line-strong bg-white px-3.5 text-sm outline-none focus:border-pin";

export function LoginForm({ linkFailed = false }: { linkFailed?: boolean }) {
  const [sendState, send, sending] = useActionState<LoginState, FormData>(sendMagicLink, {});
  const [codeState, verify, verifying] = useActionState<LoginState, FormData>(verifyCode, {});

  if (sendState.sent && sendState.email) {
    return (
      <form action={verify} className="flex flex-col gap-3">
        <p className="m-0 rounded-md border border-[#bfe0d0] bg-pin-soft px-3 py-2 text-sm text-pin-ink">
          E-mail envoyé à {sendState.email}. Tapez ici le code qu’il contient.
        </p>
        <input type="hidden" name="email" value={sendState.email} />
        <label className="flex flex-col gap-1.5 text-[13px] font-[550]">
          Code reçu par e-mail
          <input
            type="text"
            name="code"
            required
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="[0-9 ]*"
            maxLength={12}
            autoFocus
            className={`${INPUT} text-center text-lg tracking-[0.3em]`}
          />
        </label>
        {codeState.error ? <p className="m-0 text-sm text-warn-ink">{codeState.error}</p> : null}
        <Button type="submit" variant="primary" disabled={verifying}>
          {verifying ? "Vérification…" : "Se connecter"}
        </Button>
        <p className="m-0 text-xs text-subtle">
          Sur ordinateur, vous pouvez aussi simplement cliquer sur le lien de l’e-mail.
        </p>
      </form>
    );
  }

  return (
    <form action={send} className="flex flex-col gap-3">
      {linkFailed ? (
        <p className="m-0 rounded-md border border-warn-line bg-warn-soft px-3 py-2 text-sm text-warn-ink">
          Le lien n’a pas fonctionné (sur iPhone, il s’ouvre souvent dans une autre appli). Redemandez un e-mail et tapez plutôt le code qu’il contient.
        </p>
      ) : null}
      <label className="flex flex-col gap-1.5 text-[13px] font-[550]">
        Adresse e-mail
        <input type="email" name="email" required autoComplete="email" className={INPUT} />
      </label>
      {sendState.error ? <p className="m-0 text-sm text-warn-ink">{sendState.error}</p> : null}
      <Button type="submit" variant="primary" disabled={sending}>
        {sending ? "Envoi…" : "Recevoir mon code"}
      </Button>
    </form>
  );
}
