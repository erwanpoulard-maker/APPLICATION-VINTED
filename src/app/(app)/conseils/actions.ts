"use server";

import { redirect } from "next/navigation";
import { DEFAULT_SHEETS } from "@/lib/advice/defaults";
import { isAdviceTheme } from "@/lib/advice/themes";
import { createClient, getCurrentAccountId } from "@/lib/supabase/server";

export interface SheetFormState {
  error?: string;
}

const NOT_READY = "Les fiches ne peuvent pas encore être enregistrées : lancez d’abord le petit script SQL (voir le haut de la page Conseils).";

function slugify(title: string) {
  return (
    title
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 60) || "fiche"
  );
}

/** Crée ou met à jour une fiche de conseils. */
export async function saveSheet(_prev: SheetFormState, formData: FormData): Promise<SheetFormState> {
  const supabase = await createClient();
  const accountId = await getCurrentAccountId();
  if (!supabase || !accountId) return { error: "La base de données n’est pas encore branchée." };

  const get = (k: string) => {
    const v = formData.get(k);
    return typeof v === "string" ? v.replace(/\r\n/g, "\n").trim() : "";
  };
  const slug = get("slug");
  const title = get("title");
  const theme = get("theme");
  const summary = get("summary");
  const body = get("body");
  const tags = get("tags")
    .split(",")
    .map((t) => t.trim().toLowerCase())
    .filter(Boolean);

  if (!title) return { error: "Donnez un titre à la fiche." };
  if (!isAdviceTheme(theme)) return { error: "Choisissez un thème." };
  if (!body) return { error: "La fiche est vide." };

  if (slug) {
    const { data, error } = await supabase
      .from("advice_sheets")
      .update({ title, theme, summary, body, tags })
      .eq("slug", slug)
      .select("slug")
      .maybeSingle();
    if (error) return { error: NOT_READY };
    if (!data) return { error: "Fiche introuvable." };
    redirect(`/conseils/${slug}`);
  }

  // Nouvelle fiche : identifiant tiré du titre, rendu unique si besoin.
  const base = slugify(title);
  const { data: taken, error: readError } = await supabase.from("advice_sheets").select("slug").like("slug", `${base}%`);
  if (readError) return { error: NOT_READY };
  const used = new Set(["nouvelle", ...(taken ?? []).map((r) => r.slug)]);
  let newSlug = base;
  for (let i = 2; used.has(newSlug); i++) newSlug = `${base}-${i}`;

  const { error } = await supabase
    .from("advice_sheets")
    .insert({ account_id: accountId, slug: newSlug, title, theme, summary, body, tags, source: "Moi", builtin: false, sort_order: 1000 });
  if (error) return { error: NOT_READY };
  redirect(`/conseils/${newSlug}`);
}

/** Supprime une fiche écrite par le vendeur (les fiches fournies se rétablissent, elles ne se suppriment pas). */
export async function deleteSheet(formData: FormData) {
  const supabase = await createClient();
  const slug = formData.get("slug");
  if (!supabase || typeof slug !== "string") return;
  await supabase.from("advice_sheets").delete().eq("slug", slug).eq("builtin", false);
  redirect("/conseils");
}

/** Remet une fiche fournie dans sa version d'origine. */
export async function resetSheet(formData: FormData) {
  const supabase = await createClient();
  const slug = formData.get("slug");
  const original = DEFAULT_SHEETS.find((s) => s.slug === slug);
  if (!supabase || !original) return;
  await supabase
    .from("advice_sheets")
    .update({ title: original.title, theme: original.theme, summary: original.summary, body: original.body, tags: original.tags })
    .eq("slug", original.slug);
  redirect(`/conseils/${original.slug}`);
}
