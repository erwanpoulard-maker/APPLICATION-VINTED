"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { PasswordInput } from "@/app/connexion/password-input";
import { Button } from "@/components/ui/button";
import type { InscriptionResult } from "@/lib/acces/inscription";

const INPUT = "h-12 border-2 bg-white px-3.5 text-base";

/** Répond toujours par une phrase claire, même sans réseau. */
async function envoyer(body: FormData): Promise<InscriptionResult> {
  try {
    const response = await fetch("/auth/inscrire", { method: "POST", body, cache: "no-store" });
    return (await response.json()) as InscriptionResult;
  } catch {
    return { error: "Vendia ne répond pas. Vérifiez votre connexion internet, puis réessayez." };
  }
}

/** Réponse affichée quand le navigateur a envoyé le formulaire lui-même (voir /auth/inscrire). */
const SUITES: Record<string, InscriptionResult> = {
  existe: { existe: true },
  confirmer: { confirmer: true },
  echec: { error: "Le compte n’a pas été créé. Vérifiez l’adresse et le mot de passe, puis réessayez." },
};

export function InscriptionForm({ remise, bouton, suite }: { remise: string | null; bouton: string; suite?: string }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<InscriptionResult>((suite && SUITES[suite]) || {});

  async function creer(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setResult({});
    const r = await envoyer(new FormData(event.currentTarget));
    if (r.done) {
      // Rechargement complet : toutes les pages voient la nouvelle connexion.
      window.location.assign("/");
      return;
    }
    setResult(r);
    setBusy(false);
  }

  if (result.confirmer)
    return (
      <p role="status" className="m-0 border border-ciel bg-pin-soft px-3 py-2 text-pin-ink">
        Presque fini : ouvrez l’e-mail {email ? `envoyé à ${email}` : "que vous venez de recevoir"} et touchez le lien.
      </p>
    );
  return (
    <form method="post" action="/auth/inscrire" onSubmit={creer} className="flex flex-col gap-3">
      {remise ? <input type="hidden" name="remise" value={remise} /> : null}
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
        <PasswordInput name="password" required minLength={8} autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} />
        <span className="text-xs font-normal text-subtle">8 caractères au moins.</span>
      </label>
      {result.error || result.existe ? (
        <p role="alert" className="m-0 text-sm font-bold text-danger">
          {result.error ?? "Cette adresse a déjà un compte."}{" "}
          {result.existe ? (
            <Link href="/connexion" className="rv-lien">
              Se connecter
            </Link>
          ) : null}
        </p>
      ) : null}
      <Button type="submit" variant="primary" disabled={busy}>
        {busy ? "Création…" : bouton}
      </Button>
    </form>
  );
}
