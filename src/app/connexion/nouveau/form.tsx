"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { readLinkHash, type LinkContent } from "@/lib/auth/messages";
import { sendAuth } from "@/lib/auth/send";
import { PasswordInput } from "../password-input";

export function NewPasswordForm() {
  const [link, setLink] = useState<LinkContent | null>(null);
  const [state, setState] = useState<{ done?: boolean; error?: string }>({});
  const [pending, setPending] = useState(false);
  const [password, setPassword] = useState("");

  useEffect(() => {
    // L'adresse n'est connue que du navigateur ; on la lit une fois puis on retire les jetons.
    const content = readLinkHash(window.location.hash);
    window.history.replaceState(null, "", window.location.pathname);
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setLink((current) => current ?? content);
  }, []);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || !link?.ok) return;
    setPending(true);
    setState(await sendAuth("nouveau", { password, access_token: link.accessToken, refresh_token: link.refreshToken }));
    setPending(false);
  }

  if (state.done) {
    return (
      <div className="flex flex-col gap-4">
        <p role="status" className="m-0 text-base">
          <b>C’est enregistré, vous êtes connecté.</b> Si vous ouvrez Vendia avec son icône sur l’écran d’accueil, tapez-y une fois votre adresse e-mail et ce mot de passe.
        </p>
        <Link href="/" prefetch={false} className="rv-lien self-start font-bold">
          Ouvrir ma boutique
        </Link>
      </div>
    );
  }
  if (!link) return <p className="m-0 text-base">Un instant…</p>;
  if (!link.ok) {
    return (
      <div className="flex flex-col gap-4">
        <p role="alert" className="m-0 text-base">
          Ce lien n’est plus valable : il ne sert qu’une fois, et pendant une heure. Demandez-en un nouveau, il arrive tout de suite.
        </p>
        <Link href="/connexion" className="rv-lien self-start">
          Retour à la connexion
        </Link>
      </div>
    );
  }
  return (
    <form method="post" onSubmit={save} className="flex flex-col gap-3">
      {link.email ? (
        <label className="flex flex-col gap-1.5 text-base font-bold">
          Votre compte
          <input type="email" readOnly autoComplete="username" value={link.email} className="h-12 border-2 bg-white px-3.5 text-base" />
        </label>
      ) : null}
      <label className="flex flex-col gap-1.5 text-base font-bold">
        Nouveau mot de passe (8 caractères ou plus)
        <PasswordInput name="password" required minLength={8} autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} />
      </label>
      {state.error ? (
        <p role="alert" className="m-0 text-sm font-bold text-danger">
          {state.error}
        </p>
      ) : null}
      <Button type="submit" variant="primary" disabled={pending}>
        {pending ? "Enregistrement…" : "Enregistrer et me connecter"}
      </Button>
    </form>
  );
}
