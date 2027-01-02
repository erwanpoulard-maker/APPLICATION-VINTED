"use client";

import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { sendAuth } from "@/lib/auth/send";
import { PasswordInput } from "./password-input";

const INPUT = "h-12 border-2 bg-white px-3.5 text-base";

export function LoginForm({ linkFailed = false, initialError }: { linkFailed?: boolean; initialError?: string }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState<"connexion" | "email" | null>(null);
  const [loginError, setLoginError] = useState(initialError);
  const [emailError, setEmailError] = useState<string>();
  const [sent, setSent] = useState(false);

  async function login(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy("connexion");
    setLoginError(undefined);
    const result = await sendAuth("connexion", { email, password });
    if (result.done) {
      // Rechargement complet : toutes les pages voient la nouvelle connexion.
      window.location.assign("/");
      return;
    }
    setLoginError(result.error);
    setBusy(null);
  }

  async function askEmail() {
    if (busy) return;
    setBusy("email");
    setEmailError(undefined);
    const result = await sendAuth("email", { email });
    setSent(Boolean(result.done));
    setEmailError(result.error);
    setBusy(null);
  }

  return (
    <form method="post" action="/auth/entrer" onSubmit={login} className="flex flex-col gap-3">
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
      {loginError ? (
        <p role="alert" className="m-0 text-sm font-bold text-danger">
          {loginError}
        </p>
      ) : null}
      <Button type="submit" variant="primary" disabled={busy != null}>
        {busy === "connexion" ? "Connexion…" : "Se connecter"}
      </Button>

      <div className="mt-3 flex flex-col gap-2">
        {sent ? (
          <p role="status" className="m-0 border border-ciel bg-pin-soft px-3 py-2 text-sm text-pin-ink">
            E-mail envoyé. Ouvrez-le sur ce téléphone ou ailleurs, touchez le lien, et choisissez votre mot de passe. Rien reçu ? Regardez dans les indésirables.
          </p>
        ) : (
          <>
            <p className="m-0 text-sm">Mot de passe oublié, ou jamais choisi ?</p>
            <button type="button" className="rv-lien self-start text-left" onClick={askEmail} disabled={busy != null}>
              {busy === "email" ? "Envoi…" : "Choisir un nouveau mot de passe"}
            </button>
          </>
        )}
        {emailError ? (
          <p role="alert" className="m-0 text-sm font-bold text-danger">
            {emailError}
          </p>
        ) : null}
      </div>
    </form>
  );
}
