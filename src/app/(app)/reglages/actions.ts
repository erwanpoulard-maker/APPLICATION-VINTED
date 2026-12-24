"use server";

import { refresh } from "next/cache";
import { createClient, getCurrentAccountId } from "@/lib/supabase/server";
import { parseEurosToCents } from "@/lib/money";

export interface TemplateFormState {
  error?: string;
  saved?: boolean;
}

/** Enregistre les modèles de titre et de description du compte (toutes catégories). */
export async function saveTemplates(_prev: TemplateFormState, formData: FormData): Promise<TemplateFormState> {
  const supabase = await createClient();
  const accountId = await getCurrentAccountId();
  if (!supabase || !accountId) return { error: "La base de données n’est pas encore branchée." };

  for (const kind of ["titre", "description"] as const) {
    const value = formData.get(kind);
    if (typeof value !== "string" || value.trim() === "") return { error: `Le modèle de ${kind} ne peut pas être vide.` };
    const template = value.replace(/\r\n/g, "\n").trim();
    const { data: existing } = await supabase.from("text_templates").select("id").eq("kind", kind).is("category_id", null).limit(1).maybeSingle();
    const { error } = existing
      ? await supabase.from("text_templates").update({ template }).eq("id", existing.id)
      : await supabase.from("text_templates").insert({ account_id: accountId, kind, template, priority: 0 });
    if (error) return { error: "Modèle non enregistré, réessayez." };
  }
  refresh();
  return { saved: true };
}

export interface MarginFormState {
  error?: string;
  saved?: boolean;
}

/** Marge minimale par article : le prix plancher ne descend jamais sous prix d'achat + cette marge. */
export async function saveMinMargin(_prev: MarginFormState, formData: FormData): Promise<MarginFormState> {
  const supabase = await createClient();
  const accountId = await getCurrentAccountId();
  if (!supabase || !accountId) return { error: "La base de données n’est pas encore branchée." };
  const raw = formData.get("min_margin");
  const value = typeof raw === "string" && raw.trim() !== "" ? parseEurosToCents(raw) : 0;
  if (value == null) return { error: `Montant illisible : « ${raw} »` };
  const { error } = await supabase.from("account_settings").update({ min_margin_cents: value }).eq("account_id", accountId);
  if (error) return { error: "Marge non enregistrée. Si c’est la première fois, la base doit d’abord être mise à jour (voir le message de la mise à jour)." };
  refresh();
  return { saved: true };
}

/** Délai du rappel « réexaminer le prix » (jours après la mise en vente). */
export async function saveReminderDays(_prev: MarginFormState, formData: FormData): Promise<MarginFormState> {
  const supabase = await createClient();
  const accountId = await getCurrentAccountId();
  if (!supabase || !accountId) return { error: "La base de données n’est pas encore branchée." };
  const raw = String(formData.get("days") ?? "").trim();
  const days = Number(raw);
  if (!Number.isInteger(days) || days < 3 || days > 180) return { error: "Indiquez un nombre de jours entre 3 et 180." };
  const { error } = await supabase.from("account_settings").update({ reminder_default_days: days }).eq("account_id", accountId);
  if (error) return { error: "Délai non enregistré, réessayez dans un instant." };
  refresh();
  return { saved: true };
}

export interface PasswordFormState {
  error?: string;
  saved?: boolean;
}

/** Choisit le mot de passe du compte, pour se connecter sur iPhone sans passer par un e-mail. */
export async function savePassword(_prev: PasswordFormState, formData: FormData): Promise<PasswordFormState> {
  const password = String(formData.get("password") ?? "");
  const confirm = String(formData.get("confirm") ?? "");
  if (password.length < 8) return { error: "Choisissez au moins 8 caractères." };
  if (password !== confirm) return { error: "Les deux mots de passe ne sont pas identiques." };
  const supabase = await createClient();
  if (!supabase) return { error: "La base de données n’est pas encore branchée." };
  const { error } = await supabase.auth.updateUser({ password });
  if (error) {
    if (error.code === "same_password") return { saved: true };
    if (error.code === "weak_password") return { error: "Mot de passe trop simple, choisissez-en un plus long." };
    return { error: "Mot de passe non enregistré, réessayez." };
  }
  return { saved: true };
}

/** Frais habituels d'une vente, repris sur chaque nouvelle vente (même réglage que dans « Trouver »). */
export async function saveFees(_prev: MarginFormState, formData: FormData): Promise<MarginFormState> {
  const supabase = await createClient();
  const accountId = await getCurrentAccountId();
  if (!supabase || !accountId) return { error: "La base de données n’est pas encore branchée." };
  const raw = String(formData.get("fees") ?? "").trim();
  const value = raw ? parseEurosToCents(raw) : 0;
  if (value == null) return { error: `Montant illisible : « ${raw} »` };
  const { error } = await supabase.from("account_settings").update({ sourcing_cost_per_sale_cents: value }).eq("account_id", accountId);
  if (error) return { error: "Frais non enregistrés, réessayez." };
  refresh();
  return { saved: true };
}
