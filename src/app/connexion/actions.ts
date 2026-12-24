"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export interface LoginState {
  sent?: boolean;
  error?: string;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Connexion par e-mail et mot de passe.
 * Indispensable sur iPhone : le lien de l'e-mail s'ouvre dans Safari (ou dans l'app Mail/Gmail),
 * qui ne partage pas sa session avec Vendia installé sur l'écran d'accueil.
 * Le mot de passe se choisit dans Réglages, une fois connecté sur ordinateur.
 */
export async function signInWithPassword(_prev: LoginState, formData: FormData): Promise<LoginState> {
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  if (!EMAIL_RE.test(email)) return { error: "Adresse e-mail invalide." };
  if (!password) return { error: "Tapez votre mot de passe." };
  const supabase = await createClient();
  if (!supabase) return { error: "La base de données n’est pas encore branchée." };

  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) {
    return {
      error:
        "E-mail ou mot de passe incorrect. Pas encore de mot de passe ? Connectez-vous sur ordinateur avec le lien par e-mail, puis choisissez-en un dans Réglages.",
    };
  }
  redirect("/");
}

export async function sendMagicLink(_prev: LoginState, formData: FormData): Promise<LoginState> {
  const email = String(formData.get("email") ?? "").trim();
  if (!EMAIL_RE.test(email)) return { error: "Tapez d’abord votre adresse e-mail." };
  const supabase = await createClient();
  if (!supabase) return { error: "La base de données n’est pas encore branchée." };

  const h = await headers();
  const origin = h.get("origin") ?? `https://${h.get("host")}`;
  const { error } = await supabase.auth.signInWithOtp({
    email,
    options: { emailRedirectTo: `${origin}/auth/callback`, shouldCreateUser: false },
  });
  if (error) return { error: "L’envoi du lien a échoué. Réessayez dans un instant." };
  return { sent: true };
}
