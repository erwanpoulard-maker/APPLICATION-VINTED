"use server";

import { createClient as createPlainClient } from "@supabase/supabase-js";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { loginErrorMessage, resetErrorMessage } from "@/lib/auth/messages";
import { isSupabaseConfigured, supabasePublishableKey, supabaseUrl } from "@/lib/supabase/env";
import { createClient } from "@/lib/supabase/server";

export interface LoginState {
  sent?: boolean;
  error?: string;
}

export interface NewPasswordState {
  saved?: boolean;
  error?: string;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const NOT_CONFIGURED = "La base de données n’est pas encore branchée.";

function readEmail(formData: FormData): string {
  return String(formData.get("email") ?? "").trim().toLowerCase();
}

/** Connexion par e-mail et mot de passe, sur ordinateur comme sur téléphone. */
export async function signInWithPassword(_prev: LoginState, formData: FormData): Promise<LoginState> {
  const email = readEmail(formData);
  const password = String(formData.get("password") ?? "");
  if (!EMAIL_RE.test(email)) return { error: "Adresse e-mail invalide." };
  if (!password) return { error: "Tapez votre mot de passe." };
  const supabase = await createClient();
  if (!supabase) return { error: NOT_CONFIGURED };

  let { error } = await supabase.auth.signInWithPassword({ email, password });
  // Le clavier du téléphone ajoute souvent une espace après un mot proposé ou collé.
  if (error?.code === "invalid_credentials" && password.trim() && password !== password.trim()) {
    ({ error } = await supabase.auth.signInWithPassword({ email, password: password.trim() }));
  }
  if (error) return { error: loginErrorMessage(error) };
  redirect("/");
}

/**
 * Envoie l'e-mail qui permet de choisir un mot de passe.
 * Client à part, en mode « implicit » : le lien reste valable quel que soit le navigateur qui l'ouvre.
 * Avec le client habituel (PKCE), il ne marche que dans le navigateur qui l'a demandé, donc jamais
 * quand la demande vient de Vendia installé sur l'écran d'accueil de l'iPhone.
 */
export async function sendPasswordEmail(_prev: LoginState, formData: FormData): Promise<LoginState> {
  const email = readEmail(formData);
  if (!EMAIL_RE.test(email)) return { error: "Tapez d’abord votre adresse e-mail, en haut." };
  if (!isSupabaseConfigured) return { error: NOT_CONFIGURED };

  const h = await headers();
  const origin = h.get("origin") ?? `https://${h.get("host")}`;
  const supabase = createPlainClient(supabaseUrl, supabasePublishableKey, {
    auth: { flowType: "implicit", persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  // Seule adresse de retour autorisée dans Supabase ; elle renvoie ensuite vers /connexion/nouveau.
  const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${origin}/auth/callback` });
  if (error) return { error: resetErrorMessage(error) };
  return { sent: true };
}

/** Enregistre le mot de passe choisi après le lien reçu par e-mail, et connecte ce navigateur. */
export async function saveNewPassword(_prev: NewPasswordState, formData: FormData): Promise<NewPasswordState> {
  const password = String(formData.get("password") ?? "");
  if (password !== password.trim()) return { error: "Le mot de passe ne doit pas commencer ou finir par une espace." };
  if (password.length < 8) return { error: "Choisissez au moins 8 caractères." };
  const supabase = await createClient();
  if (!supabase) return { error: NOT_CONFIGURED };

  const { error: sessionError } = await supabase.auth.setSession({
    access_token: String(formData.get("access_token") ?? ""),
    refresh_token: String(formData.get("refresh_token") ?? ""),
  });
  if (sessionError) return { error: "Ce lien n’est plus valable. Demandez-en un nouveau depuis la page de connexion." };

  const { error } = await supabase.auth.updateUser({ password });
  if (error && error.code !== "same_password") {
    if (error.code === "weak_password") return { error: "Mot de passe trop simple, choisissez-en un plus long." };
    return { error: "Mot de passe non enregistré, réessayez dans un instant." };
  }
  return { saved: true };
}
