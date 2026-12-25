"use server";

import { redirect } from "next/navigation";
import { lireCode } from "@/lib/acces/essai";
import { createClient } from "@/lib/supabase/server";

export interface InscriptionState {
  error?: string;
  /** L'adresse a déjà un compte. */
  existe?: boolean;
  /** Un e-mail de confirmation est parti. */
  confirmer?: boolean;
  email?: string;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Crée un compte. L'essai, la remise et le nombre de places sont décidés par la
 * base au moment de l'inscription (private.handle_new_user), pas ici.
 */
export async function creerCompte(_prev: InscriptionState, formData: FormData): Promise<InscriptionState> {
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  const brut = String(formData.get("remise") ?? "").trim();
  const code = brut ? lireCode(brut) : null;
  if (!EMAIL_RE.test(email)) return { error: "Adresse e-mail invalide.", email };
  if (password.length < 8) return { error: "Choisissez un mot de passe d’au moins 8 caractères.", email };
  const supabase = await createClient();
  if (!supabase) return { error: "La base de données n’est pas encore branchée.", email };

  const { data: infos } = await supabase.rpc("signup_info", { p_code: code });
  const info = infos?.[0];
  if (!info) return { error: "Les inscriptions ne sont pas encore ouvertes.", email };
  if (!info.trial_open && info.percent !== 100) return { error: "Il n’y a plus de place pour un essai en ce moment. Réessayez dans quelques jours.", email };

  const { data, error } = await supabase.auth.signUp({ email, password, options: { data: info.percent ? { remise: code } : {} } });
  if (error) {
    if (error.code === "user_already_exists" || error.code === "email_exists") return { existe: true, email };
    if (error.code === "signup_disabled") return { error: "Les inscriptions ne sont pas encore ouvertes.", email };
    if (error.code === "weak_password") return { error: "Mot de passe trop simple, choisissez-en un plus long.", email };
    if (error.code === "email_address_invalid") return { error: "Adresse e-mail invalide.", email };
    if (error.status === 429) return { error: "Trop d’inscriptions en même temps, réessayez dans quelques minutes.", email };
    console.error("inscription:", error.code, error.message);
    return { error: "Le compte n’a pas pu être créé, réessayez dans un instant.", email };
  }
  if (!data.session) return { confirmer: true, email };
  redirect("/");
}
