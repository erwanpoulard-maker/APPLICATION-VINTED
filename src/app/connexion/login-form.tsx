"use client";

import { useActionState, useState } from "react";
import { Button } from "@/components/ui/button";
import { sendPasswordEmail, signInWithPassword, type LoginState } from "./actions";
import { PasswordInput } from "./password-input";

const INPUT = "h-12 border-2 bg-white px-3.5 text-base";

export function LoginForm({ linkFailed = false }: { linkFailed?: boolean }) {
  const [loginState, login, loggingIn] = useActionState<LoginState, FormData>(signInWithPassword, {});
  const [emailState, sendEmail, sending] = useActionState<LoginState, FormData>(sendPasswordEmail, {});
  // Gardés ici : sinon React vide le formulaire après chaque essai et il faut tout retaper.
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  return (
    <form action={login} className="flex flex-col gap-3">
      {linkFailed ? (
        <p className="m-0 border border-warn-line bg-warn-soft px-3 py-2 text-sm text-warn-ink">
          Ce lien n’est plus valable : il ne sert qu’une fois. Tapez votre adresse, puis « Choisir un nouveau mot de passe ».
        </p>
      ) : null}
      <label className="flex flex-col gap-1.5 text-base font-bold">
        Adresse e-mail
        <input
          type="email"
          name="email"
          required
          autoComplete="username"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className={INPUT}
        />
      </label>
      <label className="flex flex-col gap-1.5 text-base font-bold">
        Mot de passe
        <PasswordInput name="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
      </label>
      {loginState.error ? (
        <p role="alert" className="m-0 text-sm font-bold text-danger">
          {loginState.error}
        </p>
      ) : null}
      <Button type="submit" variant="primary" disabled={loggingIn}>
        {loggingIn ? "Connexion…" : "Se connecter"}
      </Button>

      <div className="mt-3 flex flex-col gap-2">
        {emailState.sent ? (
          <p role="status" className="m-0 border border-ciel bg-pin-soft px-3 py-2 text-sm text-pin-ink">
            E-mail envoyé. Ouvrez-le sur ce téléphone ou ailleurs, touchez le lien, et choisissez votre mot de passe. Rien reçu ? Regardez dans les indésirables.
          </p>
        ) : (
          <>
            <p className="m-0 text-sm">Mot de passe oublié, ou jamais choisi ?</p>
            <button type="submit" className="rv-lien self-start text-left" formAction={sendEmail} formNoValidate disabled={sending}>
              {sending ? "Envoi…" : "Choisir un nouveau mot de passe"}
            </button>
          </>
        )}
        {emailState.error ? (
          <p role="alert" className="m-0 text-sm font-bold text-danger">
            {emailState.error}
          </p>
        ) : null}
      </div>
    </form>
  );
}
