"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { sendMagicLink, signInWithPassword, type LoginState } from "./actions";

const INPUT = "h-11 rounded-xl border border-line-strong bg-white px-3.5 text-sm outline-none focus:border-pin";

export function LoginForm({ linkFailed = false }: { linkFailed?: boolean }) {
  const [loginState, login, loggingIn] = useActionState<LoginState, FormData>(signInWithPassword, {});
  const [linkState, sendLink, sending] = useActionState<LoginState, FormData>(sendMagicLink, {});

  return (
    <form action={login} className="flex flex-col gap-3">
      {linkFailed ? (
        <p className="m-0 rounded-md border border-warn-line bg-warn-soft px-3 py-2 text-sm text-warn-ink">
          Le lien n’a pas fonctionné (sur iPhone, il s’ouvre dans une autre appli). Connectez-vous plutôt avec votre mot de passe.
        </p>
      ) : null}
      <label className="flex flex-col gap-1.5 text-[13px] font-[550]">
        Adresse e-mail
        <input type="email" name="email" required autoComplete="email" className={INPUT} />
      </label>
      <label className="flex flex-col gap-1.5 text-[13px] font-[550]">
        Mot de passe
        <input type="password" name="password" autoComplete="current-password" className={INPUT} />
      </label>
      {loginState.error ? <p className="m-0 text-sm text-warn-ink">{loginState.error}</p> : null}
      <Button type="submit" variant="primary" disabled={loggingIn}>
        {loggingIn ? "Connexion…" : "Se connecter"}
      </Button>

      <div className="mt-1 flex flex-col gap-1.5 border-t border-line pt-3">
        {linkState.sent ? (
          <p className="m-0 rounded-md border border-[#bfe0d0] bg-pin-soft px-3 py-2 text-sm text-pin-ink">
            Lien envoyé. Ouvrez l’e-mail sur cet appareil et cliquez dessus.
          </p>
        ) : (
          <Button type="submit" variant="ghost" formAction={sendLink} formNoValidate disabled={sending}>
            {sending ? "Envoi…" : "Pas de mot de passe ? Recevoir un lien par e-mail"}
          </Button>
        )}
        {linkState.error ? <p className="m-0 text-sm text-warn-ink">{linkState.error}</p> : null}
        <p className="m-0 text-center text-xs text-subtle">Le lien marche sur ordinateur. Sur iPhone, utilisez le mot de passe choisi dans Réglages.</p>
      </div>
    </form>
  );
}
