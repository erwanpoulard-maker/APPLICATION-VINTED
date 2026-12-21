"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export interface LoginState {
  sent?: boolean;
  email?: string;
  error?: string;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function sendMagicLink(_prev: LoginState, formData: FormData): Promise<LoginState> {
  const email = String(formData.get("email") ?? "").trim();
  if (!EMAIL_RE.test(email)) return { error: "Adresse e-mail invalide." };
  const supabase = await createClient();
  if (!supabase) return { error: "La base de données n’est pas encore branchée." };

  const h = await headers();
  const origin = h.get("origin") ?? `https://${h.get("host")}`;
  const { error } = await supabase.auth.signInWithOtp({
    email,
    options: { emailRedirectTo: `${origin}/auth/callback`, shouldCreateUser: false },
  });
  if (error) return { error: "L’envoi du lien a échoué. Réessayez dans un instant." };
  return { sent: true, email };
}

/**
 * Connexion par le code reçu dans l'e-mail.
 * Indispensable sur iPhone : le lien de l'e-mail s'ouvre dans Safari (ou dans l'app Mail/Gmail),
 * qui ne partage pas sa session avec Vendia installé sur l'écran d'accueil. Le code, lui,
 * se tape directement là où l'on veut être connecté.
 */
export async function verifyCode(_prev: LoginState, formData: FormData): Promise<LoginState> {
  const email = String(formData.get("email") ?? "").trim();
  const token = String(formData.get("code") ?? "").replace(/\D/g, "");
  if (!EMAIL_RE.test(email)) return { error: "Adresse e-mail invalide." };
  if (token.length < 6) return { sent: true, email, error: "Tapez le code à chiffres reçu par e-mail." };
  const supabase = await createClient();
  if (!supabase) return { error: "La base de données n’est pas encore branchée." };

  const { error } = await supabase.auth.verifyOtp({ email, token, type: "email" });
  if (error) return { sent: true, email, error: "Code incorrect ou expiré. Vérifiez le dernier e-mail reçu, ou redemandez un code." };
  redirect("/");
}
